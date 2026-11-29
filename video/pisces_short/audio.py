#!/usr/bin/env python3
"""Synthesize the soundtrack: mysterious magical orchestral score, underwater
ambience, sparkles, comedic SFX, and the dialogue with music ducking."""
import os
import wave

import numpy as np
from scipy.signal import butter, lfilter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "build")
SR = 44100
DUR = 30.0
N = int(SR * DUR)
B = [0, 4.6, 11.0, 15.6, 21.6, 27.0, 30.0]
rng = np.random.default_rng(7)
tt = np.arange(N) / SR


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def lp(x, fc, order=2):
    return sosfilt(butter(order, fc / (SR / 2), "low", output="sos"), x)


def hp(x, fc, order=2):
    return sosfilt(butter(order, fc / (SR / 2), "high", output="sos"), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo / (SR / 2), hi / (SR / 2)], "band", output="sos"), x)


class Bus:
    def __init__(self):
        self.L = np.zeros(N)
        self.R = np.zeros(N)

    def add(self, start, sig, gain=1.0, pan=0.0):
        i0 = int(start * SR)
        if i0 >= N or len(sig) == 0:
            return
        if i0 < 0:
            sig = sig[-i0:]
            i0 = 0
        sig = sig[: N - i0] * gain
        self.L[i0:i0 + len(sig)] += sig * np.sqrt((1 - pan) / 2)
        self.R[i0:i0 + len(sig)] += sig * np.sqrt((1 + pan) / 2)


def env_adsr(n, a=0.01, d=0.1, s=0.7, r=0.2):
    t = np.arange(n) / SR
    total = n / SR
    e = np.where(t < a, t / max(a, 1e-4), np.where(t < a + d, 1 - (1 - s) * (t - a) / max(d, 1e-4), s))
    rel = np.clip((total - t) / max(r, 1e-4), 0, 1)
    return e * rel


def saw(f, n, detune=0.0):
    t = np.arange(n) / SR
    ph = (f * (1 + detune)) * t
    return 2 * (ph - np.floor(ph + 0.5))


def strings(notes, dur, bright=1800):
    n = int(dur * SR)
    out = np.zeros(n)
    t = np.arange(n) / SR
    for m in notes:
        f = mtof(m)
        vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t + m)
        for d in (-0.006, 0.0, 0.007):
            ph = np.cumsum(f * vib * (1 + d)) / SR
            out += 2 * (ph - np.floor(ph + 0.5))
    out = lp(out, bright) * env_adsr(n, a=min(0.6, dur * 0.3), d=0.2, s=0.9, r=min(0.6, dur * 0.3))
    return out / (len(notes) * 3)


def choir(notes, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for m in notes:
        f = mtof(m) * (1 + 0.006 * np.sin(2 * np.pi * 5.5 * t + m))
        ph = 2 * np.pi * np.cumsum(f) / SR
        src = sum(np.sin(k * ph) / k for k in range(1, 9))
        out += bp(src, 500, 1300) + 0.6 * bp(src, 250, 700)
    return out * env_adsr(n, a=min(0.8, dur * 0.35), d=0.1, s=1, r=min(0.8, dur * 0.35)) / len(notes)


def harp(m, dur=1.6):
    """Karplus-Strong pluck."""
    f = mtof(m)
    n = int(dur * SR)
    p = max(2, int(SR / f))
    buf = rng.uniform(-1, 1, p)
    out = np.zeros(n)
    for i in range(0, n, p):
        seg = buf[: min(p, n - i)]
        out[i:i + len(seg)] = seg
        buf = 0.497 * (buf + np.roll(buf, 1))
    return lp(out, 6000) * np.exp(-np.arange(n) / SR * 1.2)


def bell(m, dur=1.4, bright=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = mtof(m)
    s = (np.sin(2 * np.pi * f * t) + 0.5 * bright * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 5)
         + 0.25 * bright * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 9))
    return s * np.exp(-t * 2.2) * np.minimum(1, t / 0.002)


def pizz(m, dur=0.35):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = mtof(m)
    s = saw(f, n) * 0.6 + np.sin(2 * np.pi * f * t)
    return lp(s, 2500) * np.exp(-t * 14) * np.minimum(1, t / 0.003)


def drum(freq=60, dur=1.2, noise=0.3):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = freq * (1 + 1.5 * np.exp(-t * 18))
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4)
    s += noise * lp(rng.standard_normal(n), 900) * np.exp(-t * 12)
    return s


def whoosh(dur=0.8, up=True, lo=300, hi=4000):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = rng.standard_normal(n)
    out = np.zeros(n)
    blocks = 24
    for b in range(blocks):
        a0, a1 = b * n // blocks, (b + 1) * n // blocks
        k = b / (blocks - 1)
        fc = lo * (hi / lo) ** (k if up else 1 - k)
        out[a0:a1] = bp(x, fc * 0.7, min(fc * 1.4, SR / 2 - 100))[a0:a1]
    return out * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.5


def sparkle(dur=1.0, base=84, count=10):
    n = int(dur * SR)
    out = np.zeros(n + SR)
    for i in range(count):
        st = int(rng.uniform(0, dur * 0.8) * SR)
        b = bell(base + rng.choice([0, 3, 7, 10, 12, 15, 19]), 0.6, 0.6)
        out[st:st + len(b)] += b * rng.uniform(0.3, 1)
    return out


def blip(f0=600, f1=1200, dur=0.1):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f0 + (f1 - f0) * t / dur
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 25)


def boing(dur=0.6, f=180):
    n = int(dur * SR)
    t = np.arange(n) / SR
    fr = f * (1 + 0.5 * np.sin(2 * np.pi * 9 * t) * np.exp(-t * 4)) * (1 + t)
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t * 4)


def slide(f0, f1, dur, vib=0.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f0 * (f1 / f0) ** (t / dur) * (1 + vib * np.sin(2 * np.pi * 7 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) + 0.3 * np.sin(2 * ph)) * np.minimum(1, t / 0.02) * np.minimum(1, (dur - t) / 0.08)


def comb(x, d, g):
    """y[n] = x[n] + g*y[n-d], vectorised in chunks of d samples."""
    y = x.copy()
    for k in range(d, len(x), d):
        e = min(k + d, len(x))
        y[k:e] += g * y[k - d:e - d]
    return y


def allpass(x, d, g=0.5):
    """y[n] = -g*x[n] + x[n-d] + g*y[n-d]."""
    y = -g * x
    y[d:] += x[:-d]
    for k in range(d, len(x), d):
        e = min(k + d, len(x))
        y[k:e] += g * y[k - d:e - d]
    return y


def reverb(x, wet=0.3):
    out = np.zeros_like(x)
    for d, g in ((1557, 0.84), (1617, 0.83), (1491, 0.85), (1422, 0.86), (1277, 0.87), (1356, 0.86)):
        out += comb(x, d, g)
    for d in (225, 556, 441):
        out = allpass(out, d)
    return x * (1 - wet) + lp(out, 5000) * wet / 6


# ======================================================= MUSIC
music = Bus()
# chord plan per scene (start, dur, notes)
chords = [
    (0.0, 2.3, [50, 57, 62, 65]), (2.3, 2.3, [46, 53, 62, 65]),                        # hook: Dm  Bb
    (4.6, 1.6, [50, 57, 62, 65]), (6.2, 1.6, [43, 55, 58, 62]), (7.8, 1.6, [45, 57, 61, 64]), (9.4, 1.6, [50, 57, 62, 65]),  # myth
    (11.0, 1.55, [41, 57, 60, 64]), (12.55, 1.55, [43, 55, 59, 62]), (14.1, 1.5, [45, 57, 60, 64]),  # dream: Fmaj7 G Am
    (15.6, 3.0, [50, 57, 62, 65]), (18.6, 3.0, [46, 58, 62, 65]),                       # comedy
    (21.6, 1.35, [46, 58, 62, 65]), (22.95, 1.35, [48, 60, 64, 67]), (24.3, 1.35, [50, 57, 62, 65]), (25.65, 1.35, [53, 60, 65, 69]),  # ending
    (27.0, 3.0, [50, 57, 62, 66, 69]),                                                   # final: D major
]
for st, d, notes in chords:
    music.add(st, strings(notes, d + 0.25, 1500 if st < 21.6 else 2300), 0.55)
    music.add(st, strings([notes[0] - 12], d + 0.25, 600), 0.45)
for st, d, notes in chords[2:6] + chords[-2:]:
    music.add(st, choir(notes[1:], d + 0.3), 0.18)
# harp arpeggios throughout (not in comedy, which gets pizzicato)
for st, d, notes in chords:
    if 15.6 <= st < 21.6:
        continue
    step = 0.115 if st < 4.6 or st >= 21.6 else 0.15
    seq = sorted(notes[1:] + [notes[1] + 12, notes[2] + 12, notes[3] + 12])
    k = 0
    x = st
    while x < st + d - 0.05:
        music.add(x, harp(seq[k % len(seq)]), 0.22, pan=0.5 * np.sin(k))
        k += 1
        x += step
# celesta sparkles in the dream scene
for i in range(16):
    music.add(11.0 + i * 0.29, bell(84 + [0, 4, 7, 11, 12, 16, 19, 23][i % 8], 1.0), 0.07, pan=np.sin(i))
# comedy pizzicato walk (bouncy, a bit tense)
walk = [50, 57, 53, 57, 50, 57, 53, 57, 46, 53, 50, 53, 46, 53, 50, 53]
for i in range(24):
    music.add(15.6 + i * 0.25, pizz(walk[i % 16]), 0.35, pan=-0.3)
    if i % 2 == 1:
        music.add(15.6 + i * 0.25, pizz(walk[i % 16] + 24, 0.2), 0.12, pan=0.4)
# timpani / taiko accents
for st, g in ((0.08, 1.0), (4.6, 0.6), (11.0, 0.45), (15.6, 0.45), (21.6, 0.5), (27.0, 0.9)):
    music.add(st, drum(55, 1.4), g)
music.add(19.35, drum(40, 2.5, 0.8), 1.0)
# final shimmer
music.add(27.0, sparkle(2.5, 86, 18), 0.12)
music.add(29.2, bell(74, 1.0), 0.15)

# ======================================================= AMBIENCE + SFX
sfx = Bus()
amb = lp(rng.standard_normal(N), 350) * (0.7 + 0.3 * np.sin(2 * np.pi * 0.13 * tt))
sfx.L += amb * 0.10
sfx.R += lp(rng.standard_normal(N), 350) * 0.10
for i in range(70):  # bubble blips
    st = rng.uniform(0, 29.5)
    f0 = rng.uniform(400, 900)
    sfx.add(st, blip(f0, f0 * rng.uniform(1.6, 2.4), rng.uniform(0.04, 0.09)), 0.05, pan=rng.uniform(-0.8, 0.8))
# HOOK
sfx.add(-0.5, whoosh(0.62, True, 200, 6000), 0.35)
sfx.add(0.08, sparkle(1.2, 88, 14), 0.12)
sfx.add(0.15, whoosh(0.7, False, 400, 5000), 0.25, pan=0.5)          # spirit swoops in
for k, st in enumerate((0.2, 0.75, 1.3, 1.85)):                       # fish swirl past camera
    sfx.add(st, whoosh(0.45, k % 2 == 0, 500, 7000), 0.18, pan=(-0.7 if k % 2 else 0.7))
# MYTH
sfx.add(4.5, whoosh(0.5, True, 300, 5000), 0.25)
sfx.add(4.6, sparkle(1.0, 84, 10), 0.1)
growl_n = int(1.8 * SR)
g_t = np.arange(growl_n) / SR
growl = lp(saw(48, growl_n) * (0.6 + 0.4 * np.sin(2 * np.pi * 11 * g_t)) + 0.4 * rng.standard_normal(growl_n), 500)
sfx.add(7.8, growl * np.sin(np.pi * g_t / 1.8), 0.35, pan=0.5)
sfx.add(9.6, sparkle(1.2, 91, 16), 0.16)                               # transformation
sfx.add(9.6, slide(400, 1600, 0.4), 0.06)
sfx.add(10.45, whoosh(0.7, True, 200, 8000), 0.3)                     # into the portal
# DREAM
sfx.add(10.95, whoosh(0.4, False, 400, 6000), 0.2)
for i in range(16):
    sfx.add(11.0 + 2.2 + i * 0.13, blip(700 + 60 * i, 1500 + 80 * i, 0.07), 0.12, pan=np.sin(i * 1.7))
sfx.add(11.6, whoosh(1.2, True, 300, 2000), 0.12)                     # water swirl
# COMEDY
sfx.add(15.6, blip(500, 1400, 0.09), 0.25)                            # message pops
for st in (16.9, 17.15):                                              # ominous "dun dun"
    sfx.add(st, drum(70, 0.6, 0.1), 0.5)
    sfx.add(st, strings([38, 45], 0.25, 500), 0.6)
sfx.add(17.35, slide(500, 2200, 0.45), 0.08)                           # dot launches
sfx.add(17.35, whoosh(0.5, True, 600, 8000), 0.2)
sfx.add(17.75, slide(2400, 300, 1.6), 0.07, pan=-0.3)                  # meteor whistle
sfx.add(18.2, whoosh(1.15, True, 100, 3000), 0.3)                      # meteor roar
sfx.add(17.9, slide(800, 1500, 0.35, vib=0.02), 0.05)                  # panic squeak
sfx.add(18.45, boing(0.5, 220), 0.2)                                   # dives behind jelly
boom_n = int(2.0 * SR)
boom = lp(rng.standard_normal(boom_n), 250) * np.exp(-np.arange(boom_n) / SR * 2.2)
sfx.add(19.35, boom, 1.2)
sfx.add(19.35, sparkle(1.0, 79, 8), 0.12)
sfx.add(20.4, blip(900, 500, 0.12), 0.15)                              # tiny jelly "eep"
sfx.add(20.6, blip(1100, 1700, 0.08), 0.12)
# ENDING
sfx.add(21.5, whoosh(0.5, True, 300, 6000), 0.22)
sfx.add(22.35, boing(0.6, 150), 0.25)                                  # bubble hug squish
sfx.add(22.75, sparkle(1.6, 86, 22), 0.2)                              # rainbow explosion
sfx.add(22.75, whoosh(1.0, False, 200, 9000), 0.3)
sfx.add(22.75, drum(45, 1.6, 0.5), 0.5)
sfx.add(24.9, blip(300, 260, 0.08), 0.12)                              # odd fish blink
sfx.add(26.2, blip(330, 280, 0.08), 0.12)
# FINAL
sfx.add(26.9, whoosh(0.6, True, 200, 9000), 0.3)

# ======================================================= VOICE + MIX
with wave.open(os.path.join(BUILD, "voice_track.wav")) as w:
    voice = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
voice = np.pad(voice, (0, max(0, N - len(voice))))[:N]
NOVOICE = os.environ.get("NOVOICE") == "1"
if NOVOICE:
    voice = np.zeros(N)
voice = hp(voice, 90)
# presence boost + gentle airy reverb
voice = voice + 0.25 * bp(voice, 2500, 6000)
voice_l = reverb(voice, 0.18)
voice_r = voice_l

# ducking envelope from voice level
lvl = np.abs(voice)
win = int(0.12 * SR)
lvl = np.convolve(lvl, np.ones(win) / win, mode="same")
active = np.clip(lvl / 0.02, 0, 1)
duck_win = int(0.35 * SR)
active = np.convolve(active, np.ones(duck_win) / duck_win, mode="same")
duck = 1 - 0.68 * np.clip(active * 1.5, 0, 1)
if NOVOICE:
    duck = np.ones(N)
    active = np.zeros(N)

mL = reverb(music.L, 0.35) * duck
mR = reverb(music.R, 0.35) * duck
sL = sfx.L * (1 - 0.35 * np.clip(active, 0, 1))
sR = sfx.R * (1 - 0.35 * np.clip(active, 0, 1))


def norm(x):
    return x / (np.max(np.abs(x)) + 1e-9)


mm = max(np.max(np.abs(mL)), np.max(np.abs(mR)))
ss = max(np.max(np.abs(sL)), np.max(np.abs(sR)))
L = 0.42 * mL / mm + 0.38 * sL / ss + (0 if NOVOICE else 0.95) * norm(voice_l)
R = 0.42 * mR / mm + 0.38 * sR / ss + (0 if NOVOICE else 0.95) * norm(voice_r)
fade = np.minimum(1, np.minimum(tt / 0.02, (DUR - tt) / 0.5))
L *= fade
R *= fade
peak = max(np.max(np.abs(L)), np.max(np.abs(R)))
L = np.tanh(L / peak * 1.1) * 0.95
R = np.tanh(R / peak * 1.1) * 0.95
data = (np.stack([L, R], axis=1) * 32767).astype(np.int16)
with wave.open(os.path.join(BUILD, "soundtrack_novoice.wav" if NOVOICE else "soundtrack.wav"), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(data.tobytes())
print("soundtrack written")
