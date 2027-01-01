# SPDX-License-Identifier: MIT
"""Generate fixed public test sentences. No voice samples are stored in the repo."""
from pathlib import Path
import sys
import wave


def voice(stem):
    from huggingface_hub import hf_hub_download
    from piper.voice import PiperVoice
    model = hf_hub_download("rhasspy/piper-voices", stem + ".onnx")
    config = hf_hub_download("rhasspy/piper-voices", stem + ".onnx.json")
    return PiperVoice.load(model, config_path=config)


def mandarin(speaker, phrase):
    """Fixed pinyin avoids an additional text-to-pinyin model download."""
    import numpy as np
    tokens = []
    for part in phrase.split():
        if part in (".", ","):
            tokens.append(part)
            continue
        initial = next((x for x in ("zh", "ch", "sh", *"bpmfdtnlgkhjqxrzcsyw")
                        if part.startswith(x)), "")
        tokens.extend([initial or "Ø", part[len(initial):-1], part[-1]])
    if any(t not in speaker.config.phoneme_id_map for t in tokens):
        raise ValueError("Voice alphabet changed")
    # The fixed syllables are already phonemized. Use the voice alphabet directly.
    table = speaker.config.phoneme_id_map
    ids = list(table["^"])
    for token in tokens:
        ids.extend(table[token])
        if token in "12345.,":
            ids.extend(table["_"])
    ids.extend(table["$"])
    a = speaker.phoneme_ids_to_audio(ids)
    return np.clip(a * (28200 / (np.max(np.abs(a)) + 1e-6)), -32000, 32000).astype("<i2").tobytes()


def generate(folder):
    import onnxruntime
    onnxruntime.set_seed(1729)
    from real_speech import SCRIPTS
    zh = voice("zh/zh_CN/huayan/medium/zh_CN-huayan-medium")
    en = voice("en/en_US/lessac/medium/en_US-lessac-medium")
    rate = zh.config.sample_rate
    assert rate == en.config.sample_rate
    folder.mkdir(exist_ok=True)
    def save(tag, data):
        with wave.open(str(folder / (tag + ".wav")), "wb") as f:
            f.setparams((1, 2, rate, 0, "NONE", ""))
            f.writeframes(data)
    def english(script):
        return b"".join(chunk.audio_int16_bytes for chunk in en.synthesize(script))
    save("en", english(SCRIPTS["en"][1]))
    save("zh", mandarin(zh, "gong1 chang3 que4 ren4 yi1 yue4 shi2 wu3 hao4 chu1 huo4 , "
                        "yi2 gong4 wu3 bai3 jian4 . qing3 xiao3 wang2 jian3 cha2 bao1 zhuang1 ."))
    save("mixed", mandarin(zh, "qing3 jian3 cha2") + english("L T") +
         mandarin(zh, "shi2 er4 hao4 de5 deng1 . bao1 zhuang1 zu3 yao4 zai4 yi1 yue4 shi2 liu4 ri4 "
                  "chong2 xin1 jian3 cha2 wu3 bai3 jian4 ."))


if __name__ == "__main__":
    generate(Path(sys.argv[1]))
