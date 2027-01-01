# SPDX-License-Identifier: MIT
from pathlib import Path
import tempfile
import unittest
import wave

from real_speech import SCRIPTS, add_noise, score


class SyntheticSpeechTests(unittest.TestCase):
    def test_no_credit_for_blank(self):
        for _, _, fields in SCRIPTS.values():
            self.assertFalse(any(score("", fields).values()))

    def test_literal_variants(self):
        self.assertTrue(all(score("David ships 500 on January 15th.", SCRIPTS["en"][2]).values()))
        self.assertTrue(all(score("小王確認1月15日出貨五百件", SCRIPTS["zh"][2]).values()))
        self.assertFalse(score("5000", SCRIPTS["zh"][2])["qty"])
        self.assertFalse(score("1500", SCRIPTS["zh"][2])["qty"])
        self.assertFalse(score("五百萬", SCRIPTS["zh"][2])["qty"])
        self.assertFalse(score("11月15", SCRIPTS["zh"][2])["date"])
        self.assertTrue(score("檢查 0 對", SCRIPTS["mixed"][2])["action"])
        self.assertTrue(score("L T-12", SCRIPTS["mixed"][2])["sku"])

    def test_noise_reproducible(self):
        with tempfile.TemporaryDirectory() as td:
            src, a, b = [Path(td) / name for name in ("src.wav", "a.wav", "b.wav")]
            with wave.open(str(src), "wb") as wf:
                wf.setparams((1, 2, 16000, 0, "NONE", ""))
                wf.writeframes(b"\x50\x08\xa0\xf7" * 200)
            add_noise(src, a)
            add_noise(src, b)
            self.assertEqual(a.read_bytes(), b.read_bytes())
            self.assertNotEqual(a.read_bytes(), src.read_bytes())
