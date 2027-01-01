# SPDX-License-Identifier: MIT
"""CLI and formatting tests with a fake backend. No real speech is decoded."""

from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import transcribe


def segments(*texts):
    return (SimpleNamespace(text=text) for text in texts)


class TranscribeTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.model = root / "fake-model"
        self.model.mkdir()
        for name in ("model.bin", "tokenizer.json", "config.json"):
            (self.model / name).touch()
        self.audio = root / "fake.m4a"
        self.audio.write_bytes(b"fake")
        self.out = root / "notes.txt"
        self.args = [str(self.audio), "--model-dir", str(self.model), "--output", str(self.out)]
        self.backend = Mock()
        self.decode = self.backend.WhisperModel.return_value.transcribe
        self.enterContext(patch.dict(sys.modules, faster_whisper=self.backend))
        self.enterContext(patch.dict(os.environ))

    def run_cli(self, *options):
        self.log = StringIO()
        with redirect_stderr(self.log), redirect_stdout(self.log):
            return transcribe.main(self.args + list(options))

    def test_local_model_and_mixed_text(self):
        def fake(source, **kwargs):
            self.assertEqual(source.read(), b"fake")
            self.assertEqual(kwargs, dict(language=None, task="transcribe", vad_filter=True, beam_size=5))
            return segments(" 包裝破損。LED failed. Check 1.25 mm.", " \t標籤\u202e\x00 A\n3 "), None

        self.decode.side_effect = fake
        self.assertEqual(self.run_cli(), 0, self.log.getvalue())
        self.backend.WhisperModel.assert_called_once_with(
            str(self.model.resolve()), device="cpu", compute_type="int8", local_files_only=True
        )
        self.assertEqual(os.environ["HF_HUB_OFFLINE"], "1")
        self.assertEqual(self.out.read_bytes(), "包裝破損。\nLED failed.\nCheck 1.25 mm.\n標籤 A 3\n".encode())
        self.assertNotIn("LED", self.log.getvalue())

    def test_languages(self):
        for lang in ("en", "zh"):
            self.decode.return_value = segments("出貨" if lang == "zh" else "OK"), None
            self.assertEqual(self.run_cli("--language", lang), 0)
            self.assertEqual(self.decode.call_args.kwargs["language"], lang)
            self.out.unlink()

    def test_wrong_script_or_loop(self):
        for lang, text in (("zh", "-3-3-3-3-3-3-3-3"), ("zh", "Not Mandarin"), ("en", "word " * 12)):
            self.decode.return_value = segments(text), None
            self.assertEqual(self.run_cli("--language", lang), 1)
            self.assertFalse(self.out.exists())

    def test_no_speech(self):
        for stream in (segments(), segments("\x00 \t", "\n")):
            self.decode.return_value = stream, None
            self.assertEqual(self.run_cli(), 1)
            self.assertFalse(self.out.exists())

    def test_long_lines_match_browser_units(self):
        raw = "燈" * 599 + "📦" + "A" * 600
        lines = transcribe.draft(segments(raw)).splitlines()
        self.assertEqual("".join(lines), raw)
        self.assertEqual([transcribe.units(line) for line in lines], [599, 600, 2])
        self.assertEqual(list(transcribe.chunks("A" * 598 + " test")), ["A" * 598, "test"])

    def test_limit_and_overflow(self):
        self.assertEqual(len(transcribe.draft(segments(*["A" * 600] * 50))), 30050)
        self.decode.return_value = segments(*["note"] * 51), None
        self.assertEqual(self.run_cli(), 1)
        self.assertFalse(self.out.exists())

    def test_partial_model(self):
        (self.model / "tokenizer.json").unlink()
        self.assertEqual(self.run_cli(), 1)
        self.backend.WhisperModel.assert_not_called()
        self.assertFalse(self.out.exists())

    def test_missing_backend(self):
        with patch.dict(sys.modules, faster_whisper=None):
            self.assertEqual(self.run_cli(), 1)
            self.assertIn("faster-whisper", self.log.getvalue())

    def test_existing_output(self):
        self.out.write_bytes(b"keep")
        self.assertEqual(self.run_cli(), 1)
        self.backend.WhisperModel.assert_not_called()
        self.assertEqual(self.out.read_bytes(), b"keep")

    def test_output_created_during_decode(self):
        def race():
            self.out.write_bytes(b"keep")
            yield from segments("draft")

        self.decode.return_value = race(), None
        self.assertEqual(self.run_cli(), 1)
        self.assertEqual(self.out.read_bytes(), b"keep")

    def test_backend_failure_keeps_content_private(self):
        def failure():
            yield from segments("private")
            raise RuntimeError("private")

        self.decode.return_value = failure(), None
        self.assertEqual(self.run_cli(), 1)
        self.assertFalse(self.out.exists())
        self.assertNotIn("private", self.log.getvalue())


if __name__ == "__main__":
    unittest.main()
