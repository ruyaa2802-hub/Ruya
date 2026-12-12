#!/usr/bin/env python3
"""Video için tamamen sentetik ses: yağmur, cama vuran damlalar, oda tonu,
yumuşak piyano + pad müzik ve son sahnede kedi mırlaması. Harici örnek/ücretli servis yok."""
import os, wave
import numpy as np

SR = 48000
DUR = 20.0
N = int(SR * DUR)
rng = np.random.default_rng(42)
t = np.arange(N) / SR


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def shape_noise(n, lo, hi, slope=-0.5, seed=0):
    """FFT ile renklendirilmiş gürültü (bant + 1/f^slope eğimi)."""
    r = np.random.default_rng(seed)
    X = np.fft.rfft(r.normal(0, 1, n))
    f = np.fft.rfftfreq(n, 1 / SR)
    g = (np.maximum(f, 1) / 1000.0) ** slope * (f > 1)
    g *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4)
    y = np.fft.irfft(X * g, n)
    return y / (np.abs(y).max() + 1e-9)


def env(points):
    """(zaman, değer) noktaları arasında yumuşak zarf."""
    ts, vs = zip(*points)
    return np.interp(t, ts, vs)


# ------------------------------------------------------------ yağmur
rainL = shape_noise(N, 250, 9000, -0.6, 1)
rainR = shape_noise(N, 250, 9000, -0.6, 2)
mufL = shape_noise(N, 80, 1400, -0.9, 3)
mufR = shape_noise(N, 80, 1400, -0.9, 4)
# yağmur yoğunluğundaki küçük dalgalanmalar
gust = 1 + 0.18 * np.sin(2 * np.pi * t / 5.3) + 0.08 * np.sin(2 * np.pi * t / 1.7 + 1)
bright = env([(0, 0.0), (0.8, 0.10), (6.0, 0.16), (7.0, 0.34), (13.0, 0.38), (14.0, 0.12), (20, 0.08)]) * gust
muff = env([(0, 0.0), (6.0, 0.06), (13.0, 0.10), (14.0, 0.30), (18.2, 0.28), (20, 0.0)]) * gust
rain = np.stack([rainL * bright + mufL * muff, rainR * bright + mufR * muff], 1)

# cama vuran tek tek damlalar
drips = np.zeros((N, 2))
dens = env([(0, 0), (6.5, 0), (7.0, 5.0), (13.5, 5.0), (14.0, 1.6), (20, 1.6)])
for i in range(N // 480):
    k = i * 480 + rng.integers(0, 480)
    if rng.random() < dens[k] * 480 / SR:
        L = int(SR * 0.03)
        tt = np.arange(L) / SR
        fr = rng.uniform(1800, 4200)
        s = np.sin(2 * np.pi * fr * tt * (1 + 0.6 * tt / 0.03)) * np.exp(-tt / 0.006) * rng.uniform(0.05, 0.16)
        if k > 14 * SR:
            s *= 0.45  # son sahnede içeriden, boğuk
        pan = rng.uniform(0.2, 0.8)
        e = min(N, k + L)
        drips[k:e, 0] += s[:e - k] * (1 - pan)
        drips[k:e, 1] += s[:e - k] * pan

# oda tonu
room = shape_noise(N, 40, 300, -1.0, 9) * 0.012
room = np.stack([room, np.roll(room, 311)], 1)

# ------------------------------------------------------------ müzik
BPM = 66
beat = 60 / BPM


def note_freq(n):
    names = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
    base = names[n[0]]
    acc = 0
    o = n[1:]
    if o.startswith("#"):
        acc, o = 1, o[1:]
    elif o.startswith("b"):
        acc, o = -1, o[1:]
    midi = 12 * (int(o) + 1) + base + acc
    return 440.0 * 2 ** ((midi - 69) / 12)


def piano(freq, dur, vel):
    L = int(SR * (dur + 2.5))
    tt = np.arange(L) / SR
    y = np.zeros(L)
    for h, a in ((1, 1.0), (2, 0.45), (3, 0.22), (4, 0.12), (5, 0.06), (6, 0.03)):
        inh = 1 + 0.0004 * h * h
        y += a * np.sin(2 * np.pi * freq * h * inh * tt) * np.exp(-tt * (1.2 + 0.9 * h) * (freq / 440) ** 0.3)
    att = np.minimum(1, tt / 0.004)
    rel = np.where(tt > dur, np.exp(-(tt - dur) / 0.35), 1)
    return y * att * rel * vel


def pad(freqs, dur):
    L = int(SR * (dur + 1.5))
    tt = np.arange(L) / SR
    y = np.zeros(L)
    for f in freqs:
        for det in (-0.004, 0.0, 0.0045):
            y += np.sin(2 * np.pi * f * (1 + det) * tt + rng.uniform(0, 6.28))
            y += 0.25 * np.sin(2 * np.pi * 2 * f * (1 + det) * tt)
    a = smooth(tt / 0.9) * np.where(tt > dur, np.exp(-(tt - dur) / 0.6), 1)
    return y * a / (3 * len(freqs))


music = np.zeros((N + SR * 4, 2))


def put(sig, start, pan=0.5, gain=1.0):
    k = int(start * SR)
    e = min(len(music), k + len(sig))
    music[k:e, 0] += sig[:e - k] * gain * (1 - pan) * 1.4
    music[k:e, 1] += sig[:e - k] * gain * pan * 1.4


# akorlar: hüzünlü Am başlangıç -> pencere -> huzurlu C majöre çözülme
chords = [
    (0.6, ["A2", "E3", "A3", "C4"]), (3.3, ["F2", "C3", "F3", "A3"]),
    (6.0, ["C3", "G3", "C4", "E4"]), (8.7, ["G2", "D3", "G3", "B3"]),
    (11.2, ["A2", "E3", "A3", "C4"]), (13.4, ["F2", "C3", "F3", "A3", "E4"]),
    (15.8, ["C3", "G3", "C4", "E4", "G4"]),
]
for i, (st, ch) in enumerate(chords):
    nxt = chords[i + 1][0] if i + 1 < len(chords) else 20.5
    d = nxt - st
    put(pad([note_freq(n) for n in ch], d), st, 0.5, 0.05)
    for j, n in enumerate(ch[:4]):
        put(piano(note_freq(n), d * 0.9, 0.08 if j == 0 else 0.05), st + j * 0.16, 0.35 + 0.1 * j)

melody = [
    (1.2, "E5", 1.2), (2.4, "C5", 0.9), (3.6, "A4", 1.4), (5.2, "C5", 0.8),
    (6.4, "G4", 1.1), (7.6, "E5", 1.0), (8.9, "D5", 1.6), (10.6, "B4", 0.6),
    (11.4, "C5", 1.0), (12.4, "A4", 1.0), (13.8, "A4", 0.9), (14.7, "C5", 1.1),
    (16.0, "E5", 1.4), (17.4, "G5", 0.8), (18.0, "E5", 2.5),
]
for st, n, d in melody:
    put(piano(note_freq(n), d, 0.10), st, 0.58)
music = music[:N]

# ------------------------------------------------------------ mırlama (son sahne)
purr_base = shape_noise(N, 30, 420, -1.2, 21)
rate = 24 + 2 * np.sin(2 * np.pi * t / 3.4)
phase = np.cumsum(rate) / SR
am = (0.5 + 0.5 * np.sin(2 * np.pi * phase)) ** 3
breath = 0.55 + 0.45 * np.sin(2 * np.pi * (t - 13.0) / 3.4 - np.pi / 2)
purr = purr_base * am * breath * env([(0, 0), (14.2, 0), (15.5, 0.16), (18.0, 0.16), (20, 0)])
purr = np.stack([purr, purr], 1)

# ------------------------------------------------------------ yankı + miks
def reverb(x, secs=2.6, wet=0.32, seed=5):
    r = np.random.default_rng(seed)
    L = int(SR * secs)
    tt = np.arange(L) / SR
    out = np.zeros_like(x)
    nfft = 1 << int(np.ceil(np.log2(len(x) + L)))
    for c in range(2):
        ir = r.normal(0, 1, L) * np.exp(-tt * 6.9 / secs)
        ir[: int(SR * 0.012)] = 0
        y = np.fft.irfft(np.fft.rfft(x[:, c], nfft) * np.fft.rfft(ir, nfft), nfft)[: len(x)]
        out[:, c] = y / (np.abs(ir).sum() ** 0.5 * 6)
    return x * (1 - wet) + out * wet * 3


music = reverb(music, 3.0, 0.38)
drips = reverb(drips, 0.9, 0.25, 6)
mix = rain * 0.40 + drips * 2.0 + room + music * 2.4 + purr * 1.6
fade = smooth(t / 0.8) * (1 - smooth((t - 18.0) / 2.0))
mix *= fade[:, None]
mix = np.tanh(mix / (np.abs(mix).max() * 0.95) * 1.1) * 0.89

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cikti", "_ses.wav")
os.makedirs(os.path.dirname(out), exist_ok=True)
with wave.open(out, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix * 32767).astype("<i2").tobytes())
print("ses bitti:", out)
