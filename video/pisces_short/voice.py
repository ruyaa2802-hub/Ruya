#!/usr/bin/env python3
"""Synthesize the Turkish dialogue with Piper (free, offline), place it on the
30 s timeline and extract per-frame lip-sync data (mouth open / roundness)."""
import json
import os
import subprocess
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "build")
VOICE = os.path.join(HERE, "voices", "tr_TR-dfki-medium.onnx")
SR = 44100
FPS = 30
DUR = 30.0

# (start time in seconds, line)
LINES = [
    (0.45, "Zodyak'ın en duygusal burcu, neden sürekli başka bir dünyada yaşıyor?"),
    (4.90, "Ben Balık burcuyum. Efsaneye göre Afrodit ve Eros, bir canavardan kaçarken balığa dönüşmüşlerdi."),
    (11.15, "Su grubuyum. Sezgilerim güçlü, hayal dünyam ise biraz kontrolsüz."),
    (15.95, "Birinin mesajına nokta koyması bile, benim için duygusal bir deprem."),
    (24.30, "Bazen rüyamda gördüğüm balığı bile özlüyorum."),
]


def read_wav(path):
    with wave.open(path) as w:
        assert w.getframerate() == SR and w.getsampwidth() == 2
        data = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        if w.getnchannels() == 2:
            data = data.reshape(-1, 2).mean(axis=1)
    return data


def main():
    os.makedirs(BUILD, exist_ok=True)
    track = np.zeros(int(DUR * SR), np.float32)
    meta = []
    for i, (start, text) in enumerate(LINES, 1):
        raw = os.path.join(BUILD, f"raw_{i}.wav")
        line = os.path.join(BUILD, f"line_{i}.wav")
        subprocess.run(["python3", "-m", "piper", "-m", VOICE, "--length-scale", "0.88",
                        "--sentence-silence", "0.15", "-f", raw], input=text.encode(), check=True,
                       stderr=subprocess.DEVNULL)
        # slightly brighter, airier "water spirit" timbre; trim silence
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af",
                        "asetrate=22050*1.1,aresample=44100,atempo=1/1.1,"
                        "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                        "silenceremove=start_periods=1:start_threshold=-45dB,areverse",
                        "-ac", "1", "-ar", str(SR), line], check=True)
        d = read_wav(line)
        i0 = int(start * SR)
        track[i0:i0 + len(d)] += d[: len(track) - i0]
        meta.append({"start": start, "end": start + len(d) / SR, "text": text})
        print(f"line {i}: {start:.2f}-{start + len(d) / SR:.2f}s")

    track = track / (np.abs(track).max() + 1e-9) * 0.9
    with wave.open(os.path.join(BUILD, "voice_track.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((track * 32767).astype(np.int16).tobytes())

    # ---- lip sync: RMS envelope -> mouth open, spectral centroid -> roundness
    n = int(DUR * FPS)
    hop = SR // FPS
    win = int(0.04 * SR)
    open_, round_ = [], []
    o_s = 0.0
    for f in range(n):
        c = f * hop + hop // 2
        seg = track[max(0, c - win // 2): c + win // 2]
        rms = float(np.sqrt(np.mean(seg ** 2))) if len(seg) else 0.0
        db = 20 * np.log10(rms + 1e-6)
        target = float(np.clip((db + 42) / 26, 0, 1))
        o_s += (target - o_s) * (0.75 if target > o_s else 0.45)
        rnd = 0.0
        if rms > 0.01:
            spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
            freqs = np.fft.rfftfreq(len(seg), 1 / SR)
            cen = float((spec * freqs).sum() / (spec.sum() + 1e-9))
            rnd = float(np.clip((1900 - cen) / 1100, 0, 1))
        open_.append(round(o_s, 3))
        round_.append(round(rnd, 3))
    with open(os.path.join(BUILD, "lipsync.json"), "w") as fp:
        json.dump({"fps": FPS, "open": open_, "round": round_, "lines": meta}, fp, ensure_ascii=False)
    print("lipsync frames:", n)


if __name__ == "__main__":
    main()
