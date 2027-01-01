# SPDX-License-Identifier: MIT
"""Convert a local recording to a UTF-8 draft for Visit. Review every line."""

import argparse
import os
from pathlib import Path
import re
import sys


MAX_LINES = 50
MAX_LINE = 600
MAX_TOTAL = 32_000
UNSAFE = re.compile(r"[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]")
BREAK = re.compile(r"(?<=[。！？])\s*|(?<=[.!?])\s+")


class DraftError(Exception):
    """An error that is safe to display without disclosing recording content."""


def units(text):
    """Visit uses JavaScript string lengths, measured in UTF-16 code units."""
    return len(text.encode("utf-16-le")) // 2


def chunks(text):
    """Prefer word boundaries, keeping unspaced Chinese and long codes intact."""
    while units(text[:MAX_LINE + 1]) > MAX_LINE:
        end = MAX_LINE
        while units(text[:end]) > MAX_LINE:
            end -= 1
        space = text.rfind(" ", 0, end + 1)
        if space > 0:
            end = space
        yield text[:end]
        text = text[end:].lstrip()
    if text:
        yield text


def draft(segments):
    # Sentence and speech-segment boundaries approximate observation boundaries.
    lines = []
    for segment in segments:
        clean = " ".join(UNSAFE.sub(" ", segment.text).split())
        for sentence in BREAK.split(clean):
            for line in chunks(sentence):
                lines.append(line)
                if len(lines) > MAX_LINES:
                    raise DraftError("More than 50 lines. Split the recording and retry.")
    if not lines:
        raise DraftError("No speech detected. Check the recording and language.")
    result = "\n".join(lines) + "\n"
    if units(result) > MAX_TOTAL:
        raise DraftError("Recording exceeds the text limit. Split it and retry.")
    return result


def transcribe(audio, model_dir, output, language):
    if output.suffix.lower() != ".txt":
        raise DraftError("Choose a .txt output file.")
    if output.exists() or output.is_symlink():
        raise DraftError("Output already exists. Choose a new file.")
    if not audio.is_file():
        raise DraftError("Provide an existing local audio file.")
    # Missing tokenizer.json can cause a separate pretrained tokenizer lookup.
    required = ("model.bin", "config.json", "tokenizer.json")
    if not model_dir.is_dir() or not all((model_dir / name).is_file() for name in required):
        raise DraftError("Provide a local model directory with " + ", ".join(required) + ".")

    os.environ["HF_HUB_OFFLINE"] = "1"
    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        raise DraftError("Install the optional faster-whisper package and its dependencies.") from exc

    model = WhisperModel(
        str(model_dir.resolve()), device="cpu", compute_type="int8", local_files_only=True
    )
    with audio.open("rb") as source:
        segments, _ = model.transcribe(
            source, language=None if language == "auto" else language,
            task="transcribe", vad_filter=True, beam_size=5,
        )
        text = draft(segments)
        if (re.search(r"(.{1,16})\1{6,}", re.sub(r"\s+", "", text)) or
                (language == "zh" and not re.search(r"[\u3400-\u9fff]", text)) or
                (language == "en" and not re.search(r"[a-zA-Z]", text))):
            raise DraftError("No speech usable for this language. Check the recording.")
    # Validate the entire lazy stream before creating anything. Exclusive create
    # also protects a file created while the model was running.
    with output.open("x", encoding="utf-8", newline="\n") as target:
        target.write(text)
    return text.count("\n")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audio", type=Path, help="Local phone recording")
    parser.add_argument("--model-dir", type=Path, required=True, help="Local faster-whisper model")
    parser.add_argument("--output", type=Path, required=True, help="New .txt file")
    parser.add_argument("--language", choices=("auto", "zh", "en"), default="auto")
    args = parser.parse_args(argv)
    try:
        count = transcribe(**vars(args))
    except DraftError as exc:
        print(exc, file=sys.stderr)
        return 1
    except FileExistsError:
        print("Output already exists. Choose a new file.", file=sys.stderr)
        return 1
    except Exception as exc:
        # Media decoder and model errors can contain file names or transcript text.
        print(f"Transcription failed ({type(exc).__name__}). Check audio, model and output path.",
              file=sys.stderr)
        return 1
    print(f"Wrote {count} draft line(s). Review for one observation per line before import.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
