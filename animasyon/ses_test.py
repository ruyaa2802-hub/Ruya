"""Test sahnesi için ses: sıcak müzik yatağı + mum çıtırtısı + senkron efektler."""
import os
import wave
import numpy as np

SR = 48000
DUR = 3.0
FPS = 24
t = np.arange(int(SR * DUR)) / SR
rng = np.random.default_rng(3)


def env(n, a, r):
    e = np.ones(n)
    ai, ri = int(a * SR), int(r * SR)
    e[:ai] = np.linspace(0, 1, ai)
    e[-ri:] = np.linspace(1, 0, ri)
    return e


def note(f, start, length, amp, kind="pad"):
    n = int(length * SR)
    tt = np.arange(n) / SR
    if kind == "pad":       # yumuşak yaylı/pad: hafif detune'lu testere, alçak geçiren
        s = sum(np.sin(2 * np.pi * f * d * tt) + 0.3 * np.sin(4 * np.pi * f * d * tt) for d in (0.997, 1.0, 1.003))
        e = env(n, 0.6, 0.8)
    else:                   # tahta üflemeli / celesta hissi
        s = np.sin(2 * np.pi * f * tt) * (1 + 0.004 * np.sin(2 * np.pi * 5 * tt)) + 0.15 * np.sin(6 * np.pi * f * tt)
        e = np.exp(-tt * 2.2) * env(n, 0.03, 0.15)
    out = np.zeros_like(t)
    i = int(start * SR)
    seg = (s * e * amp)[: len(t) - i]
    out[i:i + len(seg)] += seg
    return out


mix = np.zeros_like(t)
# F majör sıcak yatak (Fmaj7 -> Dm9)
for f in (174.61, 220.0, 261.63, 329.63):
    mix += note(f, 0.0, 1.6, 0.035)
for f in (146.83, 220.0, 261.63, 329.63):
    mix += note(f, 1.4, 1.6, 0.035)
# nazik melodi
for st, f in ((0.2, 523.25), (0.7, 587.33), (1.2, 659.25), (1.9, 587.33), (2.4, 523.25)):
    mix += note(f, st, 0.9, 0.06, "lead")

# mum çıtırtısı + oda tonu
crackle = np.zeros_like(t)
for _ in range(70):
    i = rng.integers(0, len(t) - 400)
    crackle[i:i + 400] += rng.normal(0, 1, 400) * np.exp(-np.arange(400) / 40) * rng.uniform(0.02, 0.08)
room = np.convolve(rng.normal(0, 1, len(t)), np.ones(60) / 60, mode="same") * 0.01
mix += crackle + room


def place(sig, sec, amp=1.0):
    i = int(sec * SR)
    seg = sig[: len(t) - i] * amp
    mix[i:i + len(seg)] += seg


# yavru iniş "pat" (|sin(1.5πt)| = 0 noktaları)
n = int(0.12 * SR); tt = np.arange(n) / SR
pat = np.sin(2 * np.pi * (180 - 600 * tt) * tt) * np.exp(-tt * 45) + rng.normal(0, 0.15, n) * np.exp(-tt * 90)
for k in range(1, 5):
    place(pat, k / 1.5, 0.35)
# göz kırpma "tık" (kareler 30, 48, 64 -> kapanış anı)
n = int(0.08 * SR); tt = np.arange(n) / SR
blink = np.sin(2 * np.pi * 1900 * tt) * np.exp(-tt * 70)
for f in (31, 49, 65):
    place(blink, f / FPS, 0.12)

# basit oda yankısı
ir = np.zeros(int(0.35 * SR)); ir[0] = 1
for d, g in ((0.031, 0.35), (0.057, 0.25), (0.089, 0.18), (0.13, 0.12), (0.19, 0.08)):
    ir[int(d * SR)] = g
mix = np.convolve(mix, ir)[: len(t)]
mix *= env(len(t), 0.25, 0.4)
mix = mix / np.max(np.abs(mix)) * 0.8
stereo = np.stack([mix, np.roll(mix, 240) * 0.96], axis=1)

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "render", "test_ses.wav")
with wave.open(out, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((stereo * 32767).astype(np.int16).tobytes())
print(out)
