#!/usr/bin/env python3
"""Soundtrack for 'PISCES — Mira'nın Islak Bir Günü': witty jazz/bossa score (upright bass, brushes,
Rhodes, vibraphone) + underwater sound design + comic stingers, with ducking under the dialogue.

Writes build/score_novoice.wav and build/score_vo.wav (dialogue = build/voice_track.wav)."""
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
rng = np.random.default_rng(23)
BPM = 112
BEAT = 60 / BPM
CUTS = [0, 3.1, 8.0, 13.3, 18.8, 24.6, 30.0]
STOP = (19.55, 21.0)      # music drops out for the eye macro / falling dot


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def filt(x, kind, f):
    f = np.atleast_1d(np.asarray(f, float)) / (SR / 2)
    return sosfilt(butter(2, f if len(f) > 1 else f[0], kind, output="sos"), x)


class Bus:
    def __init__(self):
        self.L, self.R = np.zeros(N), np.zeros(N)

    def add(self, start, sig, gain=1.0, pan=0.0):
        i0 = int(start * SR)
        if i0 < 0:
            sig, i0 = sig[-i0:], 0
        if i0 >= N or len(sig) == 0:
            return
        sig = sig[: N - i0] * gain
        self.L[i0:i0 + len(sig)] += sig * np.sqrt((1 - pan) / 2)
        self.R[i0:i0 + len(sig)] += sig * np.sqrt((1 + pan) / 2)


def T(n):
    return np.arange(int(n * SR)) / SR


def rhodes(notes, dur):
    t = T(dur)
    out = np.zeros(len(t))
    for m in notes:
        f = mtof(m)
        out += (np.sin(2 * np.pi * f * t + 0.6 * np.sin(2 * np.pi * f * 1.0 * t) * np.exp(-t * 3))
                + 0.25 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 2)) * np.exp(-t * 1.1)
    trem = 1 + 0.15 * np.sin(2 * np.pi * 4.5 * t)
    return out * trem * np.minimum(1, t / 0.005) * np.minimum(1, (dur - t) / 0.08) / len(notes)


def bass(m, dur):
    t = T(dur)
    f = mtof(m)
    s = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) * np.exp(-t * 6) + 0.15 * np.sin(6 * np.pi * f * t) * np.exp(-t * 9)
    return s * np.exp(-t * 2.2) * np.minimum(1, t / 0.004) * np.minimum(1, (dur - t) / 0.03)


def vibes(m, dur=1.2):
    t = T(dur)
    f = mtof(m)
    s = np.sin(2 * np.pi * f * t) + 0.2 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 8)
    return s * np.exp(-t * 2.0) * (1 + 0.3 * np.sin(2 * np.pi * 6 * t)) * np.minimum(1, t / 0.002)


def brush(dur=0.18, amp=1.0):
    t = T(dur)
    return filt(rng.standard_normal(len(t)), "band", [2500, 9000]) * np.exp(-t * 18) * amp


def kick(dur=0.35):
    t = T(dur)
    return np.sin(2 * np.pi * np.cumsum(55 * (1 + 2 * np.exp(-t * 30))) / SR) * np.exp(-t * 9)


def rim():
    t = T(0.08)
    return (np.sin(2 * np.pi * 1700 * t) + filt(rng.standard_normal(len(t)), "high", 3000) * 0.4) * np.exp(-t * 60)


def swell(dur, lo=60, hi=1500):
    n = int(dur * SR)
    x = rng.standard_normal(n)
    out = np.zeros(n)
    for b in range(16):
        a0, a1 = b * n // 16, (b + 1) * n // 16
        fc = lo * (hi / lo) ** (b / 15)
        out[a0:a1] = filt(x, "band", [fc * 0.6, fc * 1.5])[a0:a1]
    return out * (np.arange(n) / n) ** 2


def whoosh(dur, up=True):
    s = swell(dur, 200, 6000)
    s *= np.sin(np.pi * np.arange(len(s)) / len(s)) / (np.arange(len(s)) / len(s) + 0.05) ** 2 * 0.05
    return s if up else s[::-1]


def blip(f0, f1, dur):
    t = T(dur)
    return np.sin(2 * np.pi * np.cumsum(np.linspace(f0, f1, len(t))) / SR) * np.exp(-t * 25)


def boing(f=160, dur=0.5):
    t = T(dur)
    return np.sin(2 * np.pi * np.cumsum(f * (1 + 0.6 * np.sin(2 * np.pi * 10 * t) * np.exp(-t * 5)) * (1 + 0.5 * t)) / SR) * np.exp(-t * 4)


def slide(f0, f1, dur):
    t = T(dur)
    ph = 2 * np.pi * np.cumsum(f0 * (f1 / f0) ** (t / dur)) / SR
    return (np.sin(ph) + 0.3 * np.sin(2 * ph)) * np.minimum(1, t / 0.02) * np.minimum(1, (dur - t) / 0.05)


def ding():
    t = T(0.8)
    b = np.zeros(len(t))
    i = int(0.1 * SR)
    b[i:] = np.sin(2 * np.pi * 1760 * t[: len(t) - i]) * np.exp(-t[: len(t) - i] * 6)
    return (np.sin(2 * np.pi * 1318.5 * t) * np.exp(-t * 7) + b) * np.minimum(1, t / 0.002)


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


def reverb(x, wet=0.3):
    out = np.zeros_like(x)
    for d, g in ((1557, 0.84), (1617, 0.83), (1491, 0.85), (1422, 0.85), (1277, 0.86), (1356, 0.85)):
        out += comb(x, d, g)
    for d in (225, 556, 441):
        out = allpass(out, d)
    return x * (1 - wet) + filt(out, "low", 5000) * wet / 6


# =================================================================== MUSIC: bossa in D minor-ish, ii-V moves
mu = Bus()
prog = [  # (bass root, rhodes voicing) per bar
    (38, [53, 57, 60, 64]), (43, [53, 55, 59, 62]), (36, [52, 55, 59, 62]), (45, [55, 58, 61, 64]),
    (38, [53, 57, 60, 64]), (34, [53, 57, 60, 62]), (43, [53, 55, 59, 64]), (45, [55, 57, 61, 64]),
    (38, [53, 57, 60, 65]), (43, [55, 59, 62, 65]), (36, [55, 59, 60, 64]), (41, [57, 60, 64, 67]),
    (38, [53, 57, 60, 64]), (43, [53, 55, 59, 62]), (34, [53, 57, 62, 65]), (45, [55, 57, 61, 64]),
]
bar = 4 * BEAT
nbar = int(DUR / bar) + 1
for b in range(nbar):
    st = b * bar
    root, chord = prog[b % len(prog)]
    if STOP[0] - bar < st < STOP[1]:
        continue
    # bossa bass: root on 1, fifth on "and of 2", root on 3
    for off, m in ((0, root), (1.5, root + 7), (2, root), (3.5, root + 7)):
        s = st + off * BEAT
        if not (STOP[0] <= s < STOP[1]):
            mu.add(s, bass(m - 12 + 12, BEAT * 1.2), 0.5)
    # rhodes comping (syncopated)
    for off, d in ((0.0, 1.2), (1.5, 0.6), (2.5, 1.2)):
        s = st + off * BEAT
        if not (STOP[0] <= s < STOP[1]):
            mu.add(s, rhodes(chord, d * BEAT), 0.28, pan=-0.25)
    # brushes + rim (bossa clave-ish)
    for k in range(8):
        s = st + k * BEAT / 2
        if not (STOP[0] <= s < STOP[1]):
            mu.add(s, brush(0.16, 0.6 + 0.4 * (k % 2)), 0.08, pan=0.3)
    for off in (0, 1.5, 3, 4.5 if False else 2.5):
        s = st + off * BEAT
        if not (STOP[0] <= s < STOP[1]):
            mu.add(s, rim(), 0.05, pan=0.4)
    if not (STOP[0] <= st < STOP[1]):
        mu.add(st, kick(), 0.25)
        mu.add(st + 2 * BEAT, kick(), 0.18)
# vibraphone melody (playful, a bit sly)
mel = [(0.2, 74, 0.5), (0.55, 77, 0.5), (0.9, 81, 1.0), (1.9, 79, 0.4), (2.3, 77, 0.8),
       (3.3, 72, 0.5), (3.7, 74, 0.5), (4.1, 76, 1.0), (5.2, 79, 0.6), (5.9, 77, 0.4), (6.3, 76, 0.9),
       (8.2, 72, 1.2), (9.6, 70, 1.2), (11.0, 69, 1.4),                        # café: sadder, slower
       (13.5, 81, 0.4), (13.9, 84, 0.4), (14.3, 86, 0.8), (15.3, 88, 0.6), (16.1, 86, 0.6), (16.8, 84, 1.4),  # dreamy rise
       (18.9, 77, 0.3), (19.2, 76, 0.3),
       (24.8, 74, 0.6), (25.5, 77, 0.6), (26.2, 81, 0.6), (26.9, 79, 0.8), (27.8, 86, 1.6)]
for st, m, d in mel:
    mu.add(st, vibes(m, d + 0.8), 0.17, pan=0.2)
# dreamy pad under the cosmic ceiling
t_ = T(5.5)
pad = sum(np.sin(2 * np.pi * mtof(m) * t_) + 0.3 * np.sin(2 * np.pi * mtof(m) * 1.004 * t_) for m in (62, 69, 72, 76, 81))
mu.add(13.4, filt(pad, "low", 2500) * np.minimum(1, t_ / 1.5) * np.minimum(1, (5.5 - t_) / 1.0) * 0.05)
# final cadence: harp gliss + chord
for i, m in enumerate([62, 66, 69, 74, 78, 81, 86, 90]):
    mu.add(28.4 + i * 0.05, vibes(m, 1.4), 0.08)
mu.add(28.4, rhodes([50, 57, 62, 66, 69], 1.6), 0.35)
mu.add(28.4, bass(26 + 12, 1.6), 0.5)

# =================================================================== SOUND DESIGN
sd = Bus()
amb = filt(rng.standard_normal(N), "low", 300)
env_amb = np.ones(N)
env_amb[int(8.0 * SR):int(9.5 * SR)] = np.linspace(0.3, 1, int(1.5 * SR))   # café starts dry
env_amb[int(13.3 * SR):int(18.8 * SR)] = 0.5
env_amb[int(24.6 * SR):] = 0.35
sd.L += amb * 0.08 * env_amb
sd.R += filt(rng.standard_normal(N), "low", 300) * 0.08 * env_amb
for i in range(45):
    st = rng.uniform(0.3, 29.5)
    f0 = rng.uniform(500, 1100)
    sd.add(st, blip(f0, f0 * 2.1, 0.06), 0.03, pan=rng.uniform(-0.8, 0.8))
# shot 1: sip, the fish pops out, crane reveal, bus
sd.add(0.15, filt(rng.standard_normal(int(0.25 * SR)), "band", [300, 1200]) * np.exp(-T(0.25) * 10), 0.15)   # sip
sd.add(0.45, blip(500, 1400, 0.12), 0.25)                       # "plop" fish out
sd.add(0.5, whoosh(1.2, True), 0.5)
sd.add(1.8, filt(rng.standard_normal(int(2.5 * SR)), "low", 180) * np.sin(np.pi * T(2.5) / 2.5), 0.35, pan=-0.4)  # bus rumble
# shot 2: lights chime, rubber stretch, coffee splash
sd.add(3.4, blip(880, 880, 0.15) + blip(1320, 1320, 0.15), 0.12)
sd.add(4.2, slide(180, 90, 0.7), 0.12)                          # stretch
sd.add(4.9, slide(90, 220, 0.5), 0.1)
sd.add(4.75, filt(rng.standard_normal(int(0.4 * SR)), "band", [400, 3000]) * np.exp(-T(0.4) * 8), 0.2)   # splash
sd.add(6.6, whoosh(0.8, False), 0.4)
sd.add(7.2, blip(300, 200, 0.4) * 0.5, 0.2)                     # Kemal sighs (bubbly)
# shot 3: café clatter, water rising, snorkels on
for k in range(6):
    sd.add(8.1 + k * 0.45, rim() * 0.5, 0.06, pan=rng.uniform(-0.5, 0.5))
sd.add(9.2, swell(3.8, 60, 900), 0.35)
sd.add(10.4, blip(700, 500, 0.1), 0.12)
sd.add(10.6, blip(720, 520, 0.1), 0.12)
sd.add(12.6, whoosh(0.8, True), 0.3)
# shot 4: pages tear & fold, ceiling opens
for k in range(8):
    sd.add(13.9 + k * 0.32, filt(rng.standard_normal(int(0.12 * SR)), "band", [1500, 6000]) * np.exp(-T(0.12) * 25), 0.1, pan=np.sin(k))
sd.add(14.6, swell(2.4, 100, 3000), 0.25)
sd.add(16.4, slide(180, 120, 2.0) * 0.5, 0.08, pan=-0.3)        # whale song
# shot 5: phone buzz, heartbeat silence, the dot, tsunami, tiny plant
for k in range(3):
    sd.add(18.85 + k * 0.12, filt(rng.standard_normal(int(0.08 * SR)), "low", 200) * 3, 0.25)
sd.add(19.0, ding(), 0.18)
for k in range(3):
    sd.add(19.6 + k * 0.45, kick(), 0.35)                       # heartbeat
sd.add(20.15, slide(1800, 600, 0.75), 0.07)                     # the dot falls
sd.add(20.9, blip(900, 300, 0.15), 0.3)                         # plip
sd.add(20.95, swell(1.4, 50, 2500)[::-1] * 0 + swell(1.4, 50, 2500), 0.7)   # tsunami rising
sd.add(22.2, filt(rng.standard_normal(int(2.0 * SR)), "low", 1200) * np.exp(-T(2.0) * 1.2), 0.45)
sd.add(21.6, boing(220, 0.35), 0.08)                            # hides behind the plant
# shot 6: calm, Neptune swell, wink
sd.add(24.6, swell(3.0, 40, 400), 0.25)
sd.add(29.35, blip(1500, 2200, 0.08), 0.12)                     # wink "ting"


def mix(with_voice):
    voice = np.zeros(N)
    if with_voice:
        with wave.open(os.path.join(BUILD, "voice_track.wav")) as w:
            v = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
        voice = np.pad(v, (0, max(0, N - len(v))))[:N]
        voice = filt(voice, "high", 80)
        voice = reverb(voice, 0.08)
    lvl = np.convolve(np.abs(voice), np.ones(int(0.12 * SR)) / int(0.12 * SR), mode="same")
    act = np.convolve(np.clip(lvl / 0.02, 0, 1), np.ones(int(0.3 * SR)) / int(0.3 * SR), mode="same")
    duck = 1 - 0.5 * np.clip(act * 1.4, 0, 1)
    mL, mR = reverb(mu.L, 0.25), reverb(mu.R, 0.25)
    sL, sR = reverb(sd.L, 0.2), reverb(sd.R, 0.2)
    mm = max(np.abs(mL).max(), np.abs(mR).max())
    ss = max(np.abs(sL).max(), np.abs(sR).max())
    vv = np.abs(voice).max() + 1e-9
    L = 0.55 * mL / mm * duck + 0.45 * sL / ss + 0.95 * voice / vv * with_voice
    R = 0.55 * mR / mm * duck + 0.45 * sR / ss + 0.95 * voice / vv * with_voice
    fade = np.minimum(1, np.minimum(tt / 0.01, (DUR - tt) / 0.4))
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
