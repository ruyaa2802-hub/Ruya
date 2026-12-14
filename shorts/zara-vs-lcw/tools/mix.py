"""Mix voice + sound effects + ducked music, mux with the rendered video.

Reads build/voice.wav, build/music.wav, build/cues.json, build/video_silent.mp4.
Writes out/ece-zara-vs-lcw.mp4 (1080x1920, -14 LUFS for Shorts).
"""
import json
import os
import subprocess
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from timeline import BUILD, ROOT  # noqa: E402

SR = 44100
MUSIC_DB = -20     # music level under speech
MUSIC_FREE_DB = -12  # music level when nobody talks
SFX_DB = -7


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR),
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def db(x):
    return 10 ** (x / 20)


def main():
    tl = json.loads((BUILD / "timeline.json").read_text())
    n = int(tl["duration"] * SR)
    voice = np.zeros(n, np.float32)
    v = load(BUILD / "voice.wav")[:n]
    voice[: len(v)] = v

    # Ducking envelope from the voice (smoothed, 80 ms attack / 400 ms release).
    hop = 441
    rms = np.sqrt(np.convolve(voice ** 2, np.ones(hop) / hop, mode="same"))
    talking = (rms > 0.02).astype(np.float32)
    env = np.zeros_like(talking)
    acc = 0.0
    up, down = 1 / (0.08 * SR), 1 / (0.4 * SR)
    for i, x in enumerate(talking):
        acc = min(1.0, acc + up) if x > acc else max(0.0, acc - down)
        env[i] = acc
    music = np.zeros(n, np.float32)
    m = load(BUILD / "music.wav")[:n]
    music[: len(m)] = m
    music *= db(MUSIC_FREE_DB) + (db(MUSIC_DB) - db(MUSIC_FREE_DB)) * env

    sfx = np.zeros(n, np.float32)
    cache = {}
    for c in json.loads((BUILD / "cues.json").read_text()):
        name = c["sfx"]
        if name not in cache:
            cache[name] = load(ROOT / "assets" / "sfx" / f"{name}.wav")
        x = cache[name] * c.get("gain", 1) * db(SFX_DB)
        i = max(0, int(c["t"] * SR))
        j = min(n, i + len(x))
        sfx[i:j] += x[: j - i]

    mix = voice + music + sfx
    peak = np.max(np.abs(mix))
    if peak > 0.98:
        mix *= 0.98 / peak
    wav = BUILD / "mix.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1",
                    "-i", "-", str(wav)], input=mix.astype(np.float32).tobytes(), check=True)

    out = ROOT / "out"
    out.mkdir(exist_ok=True)
    final = out / "ece-zara-vs-lcw.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(BUILD / "video_silent.mp4"), "-i", str(wav),
                    "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", "-ac", "2",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
                    "-movflags", "+faststart", str(final)], check=True)
    print(f"hazır: {final}")


if __name__ == "__main__":
    main()
