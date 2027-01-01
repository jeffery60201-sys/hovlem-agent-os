# SPDX-License-Identifier: MIT
"""Real CPU inference on synthetic speech only. No recording path is accepted."""
from pathlib import Path
from tempfile import TemporaryDirectory
from array import array
import argparse
import json
import math
import random
import re
import subprocess
import sys
import wave

from transcribe import transcribe, DraftError

REVISION = "d90ca5fe260221311c53c58e660288d3deb8d356"
# Score only literal variants. Seeing a date is not a shipping commitment.
SCRIPTS = {
    "en": ("en-us", "The factory confirms shipment of five hundred lamps on January fifteenth. Please ask David to check the labels.", {
        "qty": ["500", "fivehundred"], "date": ["january15", "januaryfifteenth", "jan15"],
        "name": ["david"], "action": ["shipment", "ship", "shipping"]}),
    "zh": ("cmn", "工厂确认一月十五号出货，一共五百件。请小王检查包装。", {
        "qty": ["500", "五百"], "date": ["一月十五", "1月15", "一月15", "1月十五"],
        "name": ["小王"], "action": ["出货", "出貨"]}),
    "mixed": ("cmn", "请检查 L T 十二号的灯。包装组要在一月十六日重新检查五百件。", {
        "qty": ["五百", "500"], "date": ["一月十六", "1月16", "一月16", "1月十六"],
        "sku": ["lt十二", "lt12", "lt一二"], "action": ["检查", "檢查"]})
}


def score(text, fields):
    compact = re.sub(r"[^\w\u4e00-\u9fff]+", "", text.lower())
    def literal(name, value):
        pattern = re.escape(value)
        # Numeric fields need boundaries. An action may immediately precede a number.
        if name == "qty":
            pattern = r"(?<![0-9一二三四五六七八九十百千萬万])" + pattern + r"(?![0-9一二三四五六七八九十百千萬万])"
        if name in ("date", "sku"):
            pattern += r"(?![0-9一二三四五六七八九十])"
        if name == "date" and value[0] in "一1":
            pattern = r"(?<![0-9十])" + pattern
        return bool(re.search(pattern, compact))
    return {name: any(literal(name, v) for v in choices) for name, choices in fields.items()}


def add_noise(source, dest):
    """Seeded additive white noise at approximately 12 dB SNR over the complete clip."""
    with wave.open(str(source), "rb") as wav:
        assert wav.getsampwidth() == 2 and wav.getnchannels() == 1
        params = wav.getparams()
        samples = array("h", wav.readframes(wav.getnframes()))
    if sys.byteorder != "little":
        samples.byteswap()
    deviation = math.sqrt(sum(x*x for x in samples) / len(samples)) / (10 ** 0.6)
    rng = random.Random(1729)
    out = array("h", (max(-32768, min(32767, round(x + rng.gauss(0, deviation)))) for x in samples))
    if sys.byteorder != "little":
        out.byteswap()
    with wave.open(str(dest), "wb") as wav:
        wav.setparams(params)
        wav.writeframes(out.tobytes())


def run(model, piper=False):
    rows = []
    with TemporaryDirectory() as td:
        folder = Path(td)
        if piper:
            from fixture_voice import generate
            generate(folder)
        for tag, (voice, phrase, fields) in SCRIPTS.items():
            clean = folder / (tag + ".wav")
            if not piper:
                subprocess.run(["espeak-ng", "-v", voice, "-s", "138", "-w", str(clean), phrase],
                           check=True, timeout=25)
            for noisy in [False, True]:
                name = tag + ("-noise" if noisy else "-clean")
                audio = folder / (name + ".wav") if noisy else clean
                if noisy:
                    add_noise(clean, audio)
                txt = folder / (name + ".txt")
                try:
                    transcribe(audio, model, txt, "en" if tag == "en" else "zh")
                    heard = txt.read_text(encoding="utf-8").strip()
                except DraftError as exc:
                    if "No speech" not in str(exc):
                        raise
                    heard = ""
                row = {"case": name, "text": heard, "fields": score(heard, fields)}
                print("VOICE_SAMPLE " + json.dumps(row, ensure_ascii=False), flush=True)
                rows.append(row)
    evidence = {"clips": len(rows), "nonempty": sum(bool(r["text"]) for r in rows),
                "matched": sum(sum(r["fields"].values()) for r in rows),
                "checked": sum(len(r["fields"]) for r in rows)}
    print("VOICE_RESULT " + json.dumps(evidence), flush=True)
    # Smoke test of the model path only. All errors and missed fields remain visible.
    if len(rows) != 6 or not all(rows[i]["text"] for i in (0, 2)):
        raise SystemExit("Missing clean English or Chinese output")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--model-dir", type=Path)
    group.add_argument("--download-tiny", action="store_true")
    parser.add_argument("--piper", action="store_true", help="Generate neural voices instead of eSpeak")
    args = parser.parse_args()
    if args.download_tiny:
        from huggingface_hub import snapshot_download
        args.model_dir = Path(snapshot_download("Systran/faster-whisper-tiny", revision=REVISION,
                              allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"]))
    run(args.model_dir, args.piper)
