#!/usr/bin/env python3
"""Soundtrack for 'PISCES — İki Okyanus': deep ambient score, sound design,
music cut before the punchline, notification ding, optional narration with ducking.

Writes build/score_novoice.wav and build/score_vo.wav (narration = build/voice_track.wav)."""
import os
import wave

import numpy as np
from scipy.signal import butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "build")
SR = 44100
DUR = 30.0
N = int(SR * DUR)
tt = np.arange(N) / SR
rng = np.random.default_rng(19)
CUT, DING, FINAL = 25.3, 25.75, 27.95


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def filt(x, kind, f):
    f = np.atleast_1d(f) / (SR / 2)
    return sosfilt(butter(2, f if len(f) > 1 else f[0], kind, output="sos"), x)


class Bus:
    def __init__(self):
        self.L, self.R = np.zeros(N), np.zeros(N)

    def add(self, start, sig, gain=1.0, pan=0.0):
        i0 = int(start * SR)
        if i0 < 0:
            sig, i0 = sig[-i0:], 0
        if i0 >= N:
            return
        sig = sig[: N - i0] * gain
        self.L[i0:i0 + len(sig)] += sig * np.sqrt((1 - pan) / 2)
        self.R[i0:i0 + len(sig)] += sig * np.sqrt((1 + pan) / 2)


def env(n, a, r):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-3)) * np.minimum(1, (n / SR - t) / max(r, 1e-3))


def drone(notes, dur, bright=500, a=1.5, r=1.5):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for m in notes:
        for d in (-0.004, 0.0, 0.005):
            ph = np.cumsum(mtof(m) * (1 + d) * (1 + 0.002 * np.sin(2 * np.pi * 0.2 * t + m))) / SR
            out += 2 * (ph - np.floor(ph + 0.5)) + 0.5 * np.sin(2 * np.pi * ph)
    return filt(out, "low", bright) * env(n, a, r) / (len(notes) * 3)


def piano(m, dur=3.0, vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = mtof(m)
    s = sum(np.sin(2 * np.pi * f * k * (1 + 0.0004 * k * k) * t) * np.exp(-t * (0.8 + k * 0.7)) / k for k in range(1, 8))
    s += 0.15 * filt(rng.standard_normal(n), "band", [f * 2, min(f * 8, 18000)]) * np.exp(-t * 40)
    return s * np.minimum(1, t / 0.004) * vel


def bell(m, dur=2.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = mtof(m)
    return (np.sin(2 * np.pi * f * t) + 0.45 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 3)
            + 0.2 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 7)) * np.exp(-t * 1.6) * np.minimum(1, t / 0.002)


def whale(f0, f1, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f0 * (f1 / f0) ** (t / dur) * (1 + 0.015 * np.sin(2 * np.pi * 4.5 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = sum(np.sin(k * ph) / k ** 1.3 for k in range(1, 10))
    s = filt(s, "band", [f0 * 0.8, f0 * 6])
    return s * np.sin(np.pi * t / dur) ** 1.5


def boom(dur=3.0, f=38):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.8 * np.exp(-t * 10))) / SR) * np.exp(-t * 1.4)
    return s + 0.35 * filt(rng.standard_normal(n), "low", 160) * np.exp(-t * 2.5)


def swell(dur, lo=60, hi=900, rev=False):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = rng.standard_normal(n)
    out = np.zeros(n)
    for b in range(20):
        a0, a1 = b * n // 20, (b + 1) * n // 20
        k = b / 19
        fc = lo * (hi / lo) ** k
        out[a0:a1] = filt(x, "band", [fc * 0.6, fc * 1.5])[a0:a1]
    e = (t / dur) ** 2.5
    out *= e if not rev else e[::-1]
    return out


def ping(f=1400, dur=1.6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * t) * np.exp(-t * 6) + 0.4 * np.sin(2 * np.pi * f * 1.5 * t) * np.exp(-t * 9)
    out = s.copy()
    for k, d in enumerate((0.23, 0.46, 0.69)):
        i = int(d * SR)
        out[i:] += s[: n - i] * (0.35 / (k + 1))
    return out


def ding():
    n = int(0.9 * SR)
    t = np.arange(n) / SR
    a = np.sin(2 * np.pi * 1318.5 * t) * np.exp(-t * 7)
    b = np.zeros(n)
    i = int(0.11 * SR)
    b[i:] = np.sin(2 * np.pi * 1760 * t[: n - i]) * np.exp(-t[: n - i] * 6)
    return (a + b) * np.minimum(1, t / 0.002)


def comb(x, d, g):
    y = x.copy()
    for k in range(d, len(x), d):
        e = min(k + d, len(x))
        y[k:e] += g * y[k - d:e - d]
    return y


def allpass(x, d, g=0.5):
    y = -g * x
    y[d:] += x[:-d]
    for k in range(d, len(x), d):
        e = min(k + d, len(x))
        y[k:e] += g * y[k - d:e - d]
    return y


def reverb(x, wet=0.35):
    out = np.zeros_like(x)
    for d, g in ((1557, 0.86), (1617, 0.85), (1491, 0.87), (1422, 0.87), (1277, 0.88), (1356, 0.87)):
        out += comb(x, d, g)
    for d in (225, 556, 441):
        out = allpass(out, d)
    return x * (1 - wet) + filt(out, "low", 4500) * wet / 6


# =================================================================== MUSIC
mu = Bus()
mu.add(0.0, drone([26, 33, 38], 4.6, 380, a=0.05, r=0.8), 1.0)                       # D / A low fifths
mu.add(4.1, drone([26, 33, 38, 45, 52], 5.8, 700, a=0.6, r=0.8), 0.9)                # Dm(add9) bloom
mu.add(9.4, drone([24, 31, 38, 43, 50], 6.0, 650, a=0.5, r=0.8), 0.85)               # C sus colour
mu.add(15.0, drone([22, 29, 38, 41, 48], 5.8, 520, a=0.5, r=1.0), 0.95)              # Bb, deeper
mu.add(20.4, drone([26, 33, 41, 45, 52], CUT - 20.4, 900, a=0.6, r=0.05), 0.7)       # memory pad (hard cut)
mu.add(FINAL, drone([26, 33, 38, 42, 45], DUR - FINAL, 1200, a=0.4, r=1.2), 1.0)     # resolves to D major
for i, m in enumerate([62, 69, 65, 64]):                                              # sparse piano, shot 2
    mu.add(4.4 + i * 1.25, piano(m, 3.0, 0.7), 0.22, pan=-0.3 + i * 0.2)
for i, m in enumerate([74, 72, 69, 67, 65, 64, 62, 57, 53, 50]):                      # descending motif, shot 4
    mu.add(15.3 + i * 0.52, piano(m, 2.5, 0.8 - i * 0.03), 0.24, pan=np.sin(i))
box = [81, 86, 84, 81, 79, 81, 77, 76, 74]                                            # music box, shot 5
for i, m in enumerate(box):
    st = 20.7 + i * 0.5
    if st < CUT - 0.1:
        mu.add(st, bell(m, 1.6) * (np.arange(int(1.6 * SR)) / SR < CUT - st), 0.1, pan=0.3 * np.sin(i))
mu.add(FINAL, piano(50, 3.0, 1.0), 0.3)
mu.add(FINAL, piano(57, 3.0, 0.8), 0.22)
mu.add(FINAL + 0.05, piano(66, 3.0, 0.7), 0.18)
mu.add(FINAL + 0.35, bell(86, 2.0), 0.06)

# =================================================================== SOUND DESIGN
sd = Bus()
amb = filt(rng.standard_normal(N), "low", 280) * (0.75 + 0.25 * np.sin(2 * np.pi * 0.11 * tt))
amb_r = filt(rng.standard_normal(N), "low", 280)
gate = np.ones(N)
gate[int(CUT * SR):int((FINAL - 0.3) * SR)] = 0.08                                     # the silence before the joke
sd.L += amb * 0.12 * gate
sd.R += amb_r * 0.12 * gate
for i in range(40):
    st = rng.uniform(0.3, 29)
    if CUT < st < FINAL:
        continue
    n = int(0.06 * SR)
    f0 = rng.uniform(500, 1100)
    b = np.sin(2 * np.pi * np.cumsum(np.linspace(f0, f0 * 2.2, n)) / SR) * np.exp(-np.arange(n) / SR * 40)
    sd.add(st, b, 0.03, pan=rng.uniform(-0.8, 0.8))
sd.add(-0.55, swell(0.6, 80, 2000), 0.6)                     # reverse swell into the first frame
sd.add(0.02, boom(3.5, 34), 0.9)
sd.add(0.2, swell(2.2, 40, 400)[::-1] * 0.8 + swell(2.2, 40, 400), 0.55, pan=-0.4)   # colossal fish passes
sd.add(0.9, swell(2.4, 40, 350), 0.45, pan=0.5)
sd.add(1.1, whale(160, 115, 2.6), 0.14, pan=-0.2)
for k, m in enumerate((95, 98, 102, 105)):                   # silver cord glint
    sd.add(2.35 + k * 0.04, bell(m, 1.4), 0.03, pan=0.4)
sd.add(4.25, boom(2.0, 45), 0.35)
sd.add(5.2, whale(220, 300, 2.2), 0.08, pan=0.6)
sd.add(7.0, swell(1.4, 60, 500)[::-1], 0.25)                 # cord tension
sd.add(9.55, boom(2.0, 50), 0.3)
for k, st in enumerate((10.2, 10.65, 11.1, 11.55)):          # sonar: "radar"
    sd.add(st, ping(1400 - k * 40), 0.16, pan=-0.3 + k * 0.2)
sd.add(12.2, swell(1.6, 200, 3000), 0.25)                    # boundaries made of water
sd.add(13.6, swell(1.6, 300, 6000), 0.35)                    # through the door
sd.add(15.15, boom(2.5, 36), 0.5)
sd.add(15.4, swell(5.0, 30, 250), 0.35)                      # vertigo descent
sd.add(18.0, whale(120, 90, 2.5), 0.12, pan=0.3)
sd.add(20.55, boom(1.8, 50), 0.25)
sd.add(DING, ding(), 0.28)                                   # the message
sd.add(FINAL - 0.05, boom(2.5, 38), 0.6)
sd.add(FINAL - 0.6, swell(0.6, 100, 4000), 0.3)


def mix(with_voice):
    voice = np.zeros(N)
    if with_voice:
        with wave.open(os.path.join(BUILD, "voice_track.wav")) as w:
            v = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
        voice = np.pad(v, (0, max(0, N - len(v))))[:N]
        voice = filt(voice, "high", 80)
        voice = voice + 0.2 * filt(voice, "band", [2500, 6000])
        voice = reverb(voice, 0.12)
    lvl = np.convolve(np.abs(voice), np.ones(int(0.12 * SR)) / int(0.12 * SR), mode="same")
    act = np.convolve(np.clip(lvl / 0.02, 0, 1), np.ones(int(0.35 * SR)) / int(0.35 * SR), mode="same")
    duck = 1 - 0.55 * np.clip(act * 1.4, 0, 1)
    mL, mR = reverb(mu.L, 0.45), reverb(mu.R, 0.45)
    sL, sR = reverb(sd.L, 0.25), reverb(sd.R, 0.25)
    mm = max(np.abs(mL).max(), np.abs(mR).max())
    ss = max(np.abs(sL).max(), np.abs(sR).max())
    vv = np.abs(voice).max() + 1e-9
    L = 0.5 * mL / mm * duck + 0.45 * sL / ss + 0.95 * voice / vv * with_voice
    R = 0.5 * mR / mm * duck + 0.45 * sR / ss + 0.95 * voice / vv * with_voice
    fade = np.minimum(1, np.minimum(tt / 0.01, (DUR - tt) / 0.6))
    L, R = L * fade, R * fade
    pk = max(np.abs(L).max(), np.abs(R).max())
    L, R = np.tanh(L / pk * 1.1) * 0.95, np.tanh(R / pk * 1.1) * 0.95
    name = "score_vo.wav" if with_voice else "score_novoice.wav"
    with wave.open(os.path.join(BUILD, name), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.stack([L, R], 1) * 32767).astype(np.int16).tobytes())
    print("wrote", name)


mix(False)
mix(True)
