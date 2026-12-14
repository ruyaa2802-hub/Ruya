"""Synthesise every sound effect and the background music (no samples, no licences).

Writes assets/sfx/*.wav and build/music.wav (length = video length).
"""
import json
import os
import subprocess
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from timeline import BUILD, ROOT  # noqa: E402

SR = 44100
rng = np.random.default_rng(7)


def t_(d):
    return np.arange(int(d * SR)) / SR


def env(d, a=0.005, decay=8.0):
    t = t_(d)
    e = np.exp(-t * decay)
    na = max(1, int(a * SR))
    e[:na] *= np.linspace(0, 1, na)
    return e


def lowpass(x, cutoff):
    # one-pole low-pass
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def bandnoise(d, lo, hi):
    n = rng.standard_normal(int(d * SR))
    f = np.fft.rfft(n)
    fr = np.fft.rfftfreq(len(n), 1 / SR)
    f[(fr < lo) | (fr > hi)] = 0
    return np.fft.irfft(f, len(n))


def norm(x, peak=0.9):
    m = np.max(np.abs(x)) or 1
    return (x / m * peak).astype(np.float32)


def pop():
    d = 0.14
    t = t_(d)
    f = 900 * np.exp(-t * 25) + 300
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(d, 0.002, 30))


def whoosh():
    d = 0.45
    n = bandnoise(d, 300, 6000)
    t = t_(d)
    shape = np.sin(np.pi * t / d) ** 2
    return norm(n * shape, 0.6)


def ding():
    d = 0.9
    t = t_(d)
    x = sum(a * np.sin(2 * np.pi * f * t) for f, a in [(1568, 1), (3136, .35), (4700, .15)])
    return norm(x * env(d, 0.002, 6), 0.55)


def bell():  # boxing ring bell
    d = 1.6
    t = t_(d)
    x = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * dc)
            for f, a, dc in [(820, 1, 2.5), (1650, .6, 3.5), (2480, .4, 5), (3410, .25, 6)])
    hits = x.copy()
    lag = int(0.18 * SR)
    hits[lag:] += 0.8 * x[:-lag]
    return norm(hits * env(d, 0.001, 0.0), 0.8)


def kaching():
    d = 0.9
    t = t_(d)
    clank = bandnoise(0.08, 1500, 7000) * env(0.08, 0.001, 50)
    x = np.zeros(int(d * SR))
    x[: len(clank)] += clank * 0.8
    s = int(0.07 * SR)
    ring = sum(a * np.sin(2 * np.pi * f * t[:-s]) for f, a in [(2093, 1), (2637, .8), (3136, .6)])
    x[s:] += ring * np.exp(-t[:-s] * 5)
    return norm(x, 0.7)


def printer():  # receipt printer line
    d = 0.5
    x = np.zeros(int(d * SR))
    for k in range(14):
        i = int(k * 0.032 * SR)
        click = bandnoise(0.012, 2000, 8000) * env(0.012, 0.0005, 200)
        x[i:i + len(click)] += click
    hum = np.sin(2 * np.pi * 180 * t_(d)) * 0.08 * np.sin(np.pi * t_(d) / d)
    return norm(x + hum, 0.45)


def rip():
    d = 0.55
    n = bandnoise(d, 800, 9000)
    t = t_(d)
    grain = (rng.random(len(n)) > 0.6).astype(float)
    grain = lowpass(grain, 900)
    return norm(n * grain * np.sin(np.pi * t / d) ** 0.5, 0.7)


def thud():
    d = 0.35
    t = t_(d)
    f = 120 * np.exp(-t * 12) + 45
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(d, 0.002, 12), 0.9)


def tick():
    d = 0.05
    return norm(bandnoise(d, 3000, 9000) * env(d, 0.0005, 120), 0.4)


def music(duration):
    """Light, bouncy loop: 104 bpm, piano-ish chords, bass, soft drums."""
    bpm = 104
    beat = 60 / bpm
    n = int(duration * SR) + SR
    out = np.zeros(n)
    chords = [  # Am - F - C - G (as MIDI)
        [57, 60, 64], [53, 57, 60], [48, 55, 60], [55, 59, 62]]
    bass = [45, 41, 48, 43]

    def note(m, d, vol, bright=3):
        t = t_(d)
        f = 440 * 2 ** ((m - 69) / 12)
        x = sum(np.sin(2 * np.pi * f * k * t) / (k ** bright) for k in range(1, 5))
        return x * np.exp(-t * 3.2) * vol * np.minimum(1, t / 0.004)

    bar = 4 * beat
    nbars = int(duration / bar) + 2
    kick = thud() * 0.55
    hat = tick() * 0.35
    for b in range(nbars):
        c = chords[b % 4]
        t0 = b * bar
        for k in range(8):  # eighth-note chord stabs, off-beats louder
            if k % 2 == 1 or k == 0:
                i = int((t0 + k * beat / 2) * SR)
                for m in c:
                    x = note(m + 12, beat * 0.9, 0.06 if k else 0.08)
                    out[i:i + len(x)] += x[: max(0, n - i)]
        for k in range(4):
            i = int((t0 + k * beat) * SR)
            x = note(bass[b % 4], beat * 0.95, 0.22, bright=1.5)
            out[i:i + len(x)] += x[: max(0, n - i)]
            if k in (0, 2):
                out[i:i + len(kick)] += kick[: max(0, n - i)]
            for h in (0, 1):
                j = int((t0 + k * beat + h * beat / 2) * SR)
                out[j:j + len(hat)] += hat[: max(0, n - j)]
    out = out[: int(duration * SR)]
    fade = int(1.2 * SR)
    out[-fade:] *= np.linspace(1, 0, fade)
    return norm(out, 0.8)


def save(path, x):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1",
                    "-i", "-", str(path)], input=x.astype(np.float32).tobytes(), check=True)


def main():
    out = ROOT / "assets" / "sfx"
    out.mkdir(parents=True, exist_ok=True)
    for name, fn in [("pop", pop), ("whoosh", whoosh), ("ding", ding), ("bell", bell),
                     ("kaching", kaching), ("printer", printer), ("rip", rip),
                     ("thud", thud), ("tick", tick)]:
        save(out / f"{name}.wav", fn())
    tl = json.loads((BUILD / "timeline.json").read_text())
    save(BUILD / "music.wav", music(tl["duration"]))
    print("efektler ve müzik hazır")


if __name__ == "__main__":
    main()
