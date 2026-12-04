"""Terlik Sınavı — tam ses miksi (müzik + efekt + sözsüz karakter sesleri), kare senkronlu.

Çekim başlangıçları (sn): s1 0 · s2 2 · s3a 5 · s3b 6.292 · s3c 7.583 · s4 9 · s5 11 · s6 13 · s7 16 · son 19
"""
import os
import wave
import numpy as np

SR = 48000
DUR = 19.0
F = 24
n_total = int(SR * DUR)
rng = np.random.default_rng(7)
music = np.zeros(n_total)
sfx = np.zeros(n_total)
S = dict(s1=0, s2=2, s3a=5, s3b=5 + 31 / F, s3c=5 + 62 / F, s4=9, s5=11, s6=13, s7=16)


def at(shot, frame):
    return S[shot] + (frame - 1) / F


def tt(d):
    return np.arange(int(d * SR)) / SR


def adsr(n, a=0.01, r=0.1):
    e = np.ones(n)
    ai, ri = min(n, int(a * SR)), min(n, int(r * SR))
    if ai: e[:ai] = np.linspace(0, 1, ai)
    if ri: e[-ri:] *= np.linspace(1, 0, ri)
    return e


def put(buf, sig, sec, gain=1.0):
    i = int(sec * SR)
    if i >= len(buf): return
    seg = sig[: len(buf) - i] * gain
    buf[i:i + len(seg)] += seg


def bandpass(x, lo, hi):
    X = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR)
    X[(fr < lo) | (fr > hi)] = 0
    return np.fft.irfft(X, len(x))


def lowpass(x, hi):
    return bandpass(x, 0, hi)


def noise(d):
    return rng.normal(0, 1, int(d * SR))


# ---------------------------------------------------------------- enstrümanlar
def strings(f, d, amp=0.05, a=0.3, r=0.5):
    t = tt(d)
    s = sum(np.sign(np.sin(2 * np.pi * f * k * t + k)) * 0.0 + np.sin(2 * np.pi * f * k * t * (1 + 0.003 * np.sin(2 * np.pi * 5.5 * t))) / k
            for k in range(1, 7))
    return lowpass(s * adsr(len(t), a, r), 3500) * amp


def pizz(f, amp=0.12):
    t = tt(0.35)
    s = (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(4 * np.pi * f * t) + 0.2 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 14)
    return s * adsr(len(t), 0.003, 0.05) * amp


def clarinet(f, d, amp=0.1, vib=True):
    t = tt(d)
    ph = 2 * np.pi * f * t + (0.02 * np.sin(2 * np.pi * 5 * t) * 2 * np.pi if vib else 0)
    s = np.sin(ph) + 0.45 * np.sin(3 * ph) + 0.2 * np.sin(5 * ph) + 0.08 * np.sin(7 * ph)
    return lowpass(s * adsr(len(t), 0.08, 0.35), 4000) * amp


def celesta(f, amp=0.1, d=1.2):
    t = tt(d)
    s = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 4.01 * t) * np.exp(-t * 8)) * np.exp(-t * 3)
    return s * adsr(len(t), 0.002, 0.2) * amp


def brass_hit(f, d=1.0, amp=0.25):
    t = tt(d)
    s = sum(np.sin(2 * np.pi * f * k * t) / k ** 0.8 for k in range(1, 9))
    return lowpass(s * np.exp(-t * 2.5) * adsr(len(t), 0.01, 0.3), 2500) * amp


def timpani(f=65, amp=0.5):
    t = tt(1.2)
    s = np.sin(2 * np.pi * f * t * (1 + 0.15 * np.exp(-t * 20))) * np.exp(-t * 3.5)
    return (s + lowpass(noise(1.2) * np.exp(-t * 30), 400) * 0.3) * amp


def choir(f, d, amp=0.08):
    t = tt(d); out = np.zeros(len(t))
    for det in (0.995, 1.0, 1.006):
        ph = 2 * np.pi * f * det * t + 0.01 * np.sin(2 * np.pi * 4.5 * t) * 2 * np.pi
        saw = sum(np.sin(k * ph) / k for k in range(1, 16))
        out += saw
    v = bandpass(out, 500, 1100) * 1.2 + bandpass(out, 100, 400) * 0.6  # "aa" formantları
    return v * adsr(len(t), 0.5, 0.6) * amp


# ---------------------------------------------------------------- efektler
def whoosh(d=0.4, lo=300, hi=3000, amp=0.4):
    t = tt(d); x = noise(d)
    env = np.sin(np.pi * t / d) ** 2
    return bandpass(x, lo, hi) * env * amp


def thump(f=55, amp=0.9, d=0.5):
    t = tt(d)
    return (np.sin(2 * np.pi * f * t * (1 + 0.6 * np.exp(-t * 25))) * np.exp(-t * 9)
            + lowpass(noise(d) * np.exp(-t * 40), 300) * 0.5) * amp


def tap(amp=0.3):
    t = tt(0.08)
    return (bandpass(noise(0.08), 1500, 6000) * np.exp(-t * 90) + np.sin(2 * np.pi * 900 * t) * np.exp(-t * 60) * 0.5) * amp


def boing(f0=180, f1=420, d=0.35, amp=0.3):
    t = tt(d); f = f0 + (f1 - f0) * (1 - np.exp(-t * 12)) + 25 * np.sin(2 * np.pi * 18 * t)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6) * amp


def bonk(amp=0.5):
    t = tt(0.3)
    s = np.sin(2 * np.pi * 520 * t) * np.exp(-t * 25) + np.sin(2 * np.pi * 1310 * t) * np.exp(-t * 35) * 0.5
    return (s + bandpass(noise(0.3), 800, 4000) * np.exp(-t * 60) * 0.4) * amp


def ding(f=1568, amp=0.25):
    return celesta(f, amp, 1.5) + celesta(f * 2, amp * 0.4, 1.5)


def sparkle(amp=0.12):
    out = np.zeros(int(0.6 * SR))
    for i, f in enumerate((2093, 2637, 3136, 4186)):
        put(out, celesta(f, amp, 0.4), i * 0.06)
    return out


def puff(amp=0.3):
    t = tt(0.3)
    return lowpass(noise(0.3), 900) * np.exp(-t * 14) * amp


def rattle(d, rate=28, amp=0.15):
    out = np.zeros(int(d * SR))
    for k in range(int(d * rate)):
        put(out, tap(1.0) * rng.uniform(0.4, 1.0), k / rate + rng.uniform(0, 0.01))
    return out * amp


def record_scratch(amp=0.4):
    t = tt(0.45)
    f = 900 + 700 * np.sin(2 * np.pi * 2.2 * t)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.4 + bandpass(noise(0.45), 1500, 6000) * 0.6
    return s * np.exp(-t * 4) * adsr(len(t), 0.005, 0.05) * amp


def dust_debris(d=1.2, amp=0.25):
    t = tt(d)
    return bandpass(noise(d), 2000, 9000) * np.exp(-t * 3) * amp


# ---------------------------------------------------------------- sözsüz ses (cartoon vocal)
def voice(f_curve, d, formant=(700, 1200), amp=0.2, breath=0.1):
    t = tt(d)
    f = f_curve(t)
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = sum(np.sin(k * ph) / k ** 1.2 for k in range(1, 18))
    v = bandpass(src, formant[0] * 0.6, formant[0] * 1.4) + 0.6 * bandpass(src, formant[1] * 0.7, formant[1] * 1.3) + 0.2 * src
    v += bandpass(noise(d), 1500, 5000) * breath
    return lowpass(v * adsr(len(t), 0.02, 0.06), 6000) * amp


def squeak(amp=0.18):   # yavru "ıh!"
    return voice(lambda t: 650 + 500 * (t / 0.18), 0.18, (900, 2400), amp)


def whimper(amp=0.15):
    return voice(lambda t: 600 - 120 * t + 40 * np.sin(2 * np.pi * 7 * t), 0.7, (800, 2200), amp)


def gasp(f=420, amp=0.15):
    return voice(lambda t: f + 200 * t, 0.25, (800, 1800), amp, breath=0.8)


def giggle(n=6, f=620, amp=0.16):
    out = np.zeros(int((n * 0.13 + 0.2) * SR))
    for i in range(n):
        g = voice(lambda t, i=i: f + 60 * np.sin(i) - 300 * t, 0.09, (950, 2600), amp, breath=0.4)
        put(out, g, i * 0.13)
    return out


def sigh(amp=0.25):
    d = 1.0; t = tt(d)
    v = voice(lambda t: 260 - 70 * t, d, (600, 1100), 0.5, breath=1.5)
    return v * np.sin(np.pi * t / d) * amp


def hmm_grin(amp=0.14):  # anne "hı-hı" sırıtma
    return voice(lambda t: 330 + 40 * np.sign(np.sin(2 * np.pi * 5 * t)), 0.4, (400, 900), amp)


# ================================================================= MİKS
# --- s1: dramatik vuruş -> whip -> wah-wah
put(music, brass_hit(110, 1.0, 0.3) + brass_hit(164.8, 1.0, 0.2), 0.0)
put(music, timpani(55, 0.6), 0.0)
put(sfx, rattle(0.9, 30, 0.08), 0.05)
put(sfx, gasp(520, 0.12), 0.1)
put(sfx, whoosh(0.35, 400, 5000, 0.5), at("s1", 19))
for i, f in enumerate((233.1, 220.0, 207.7, 196.0)):   # wah-wah-wah-waaah
    tb = clarinet(f, 0.38 if i < 3 else 0.8, 0.12)
    tb = tb * (0.6 + 0.4 * np.abs(np.sin(np.pi * np.arange(len(tb)) / SR * 4)))
    put(music, tb, at("s1", 27) + i * 0.24)
put(sfx, hmm_grin(), at("s1", 32))

# --- s2..s3c: oyunbaz pizzicato (C majör, 132 bpm)
beat = 60 / 132
seq = [261.6, 329.6, 392.0, 329.6, 293.7, 349.2, 440.0, 349.2, 329.6, 392.0, 523.3, 392.0, 293.7, 392.0, 493.9, 392.0]
bass = [130.8, 174.6, 196.0, 130.8]
t0, k = S["s2"], 0
while t0 < S["s4"] - 0.05:
    put(music, pizz(seq[k % len(seq)], 0.10), t0)
    if k % 4 == 0:
        put(music, pizz(bass[(k // 4) % 4] / 2, 0.16), t0)
    t0 += beat / 2; k += 1
put(sfx, whoosh(0.4, 300, 3000, 0.25), at("s2", 12))
put(sfx, whoosh(0.5, 200, 2500, 0.35), at("s2", 18))
put(sfx, puff(0.35), at("s2", 24))
put(sfx, tap(0.5), at("s2", 31)); put(sfx, tap(0.3), at("s2", 32))
put(sfx, ding(1568, 0.22), at("s2", 40))
put(sfx, sparkle(0.12), at("s2", 45))
put(sfx, hmm_grin(0.1), at("s2", 36))

put(sfx, whoosh(0.45, 300, 3000, 0.3), at("s3a", 2))
put(sfx, boing(200, 380, 0.3, 0.22), at("s3a", 6))
put(sfx, bonk(0.55), at("s3a", 13))
put(sfx, squeak(0.2), at("s3a", 15))
put(sfx, boing(500, 250, 0.4, 0.12), at("s3a", 18))

put(sfx, rattle(0.8, 22, 0.14), at("s3b", 1))
put(sfx, whoosh(0.8, 200, 1500, 0.25), at("s3b", 1))
for i in range(4):   # sersem kuş cıvıltısı
    put(sfx, celesta(2600 + 300 * (i % 2), 0.07, 0.25), at("s3b", 21) + i * 0.11)

put(sfx, whoosh(0.3, 400, 4000, 0.3), at("s3c", 2))
put(sfx, thump(110, 0.35, 0.3), at("s3c", 12))
put(sfx, rattle(0.85, 34, 0.12), at("s3c", 14))
put(sfx, whimper(0.14), at("s3c", 17))

# --- s4: müzik durur, hüzünlü klarnet + iç çekiş
put(music, clarinet(392.0, 0.7, 0.09), at("s4", 4))
put(music, clarinet(349.2, 0.7, 0.09), at("s4", 20))
put(music, clarinet(293.7, 1.0, 0.09), at("s4", 36))
put(sfx, tap(0.15), at("s4", 17))
put(sfx, sigh(0.28), at("s4", 20))

# --- s5: bas drone + ağır adımlar
dr = tt(2.0)
drone = (np.sin(2 * np.pi * 41.2 * dr) + 0.5 * np.sin(2 * np.pi * 61.7 * dr) + 0.2 * np.sin(2 * np.pi * 82.4 * dr)) * adsr(len(dr), 0.4, 0.2)
put(music, drone * 0.22, S["s5"])
put(sfx, thump(45, 1.0, 0.7), at("s5", 8))
put(sfx, thump(42, 1.1, 0.7), at("s5", 26))
put(sfx, rattle(0.3, 40, 0.06), at("s5", 9)); put(sfx, rattle(0.3, 40, 0.06), at("s5", 27))
put(sfx, gasp(480, 0.13), at("s5", 31))
put(sfx, gasp(640, 0.1), at("s5", 33))

# --- s6: düşüş whoosh -> ağır çekim koro -> GÜM
put(sfx, whoosh(0.5, 150, 2500, 0.55), at("s6", 1))
dr = tt(1.8); slow = np.sin(2 * np.pi * 36.7 * dr) * adsr(len(dr), 0.2, 0.3) * 0.18
put(music, slow, at("s6", 10))
for f in (220.0, 277.2, 329.6):
    put(music, choir(f, 1.8, 0.05), at("s6", 10))
put(sfx, whoosh(1.6, 80, 600, 0.3), at("s6", 12))
put(sfx, thump(38, 1.4, 1.0), at("s6", 53))
put(sfx, dust_debris(1.2, 0.22), at("s6", 53))
put(music, brass_hit(110, 1.2, 0.35) + brass_hit(138.6, 1.2, 0.25) + brass_hit(164.8, 1.2, 0.22), at("s6", 54))
put(music, timpani(55, 0.6), at("s6", 54))
for f in (440.0, 554.4, 659.3):
    put(music, choir(f, 0.9, 0.05), at("s6", 55))
put(sfx, hmm_grin(0.12), at("s6", 58))

# --- s7: plak cızırtısı -> sessizlik -> bayılma -> kıkırdama + kapanış
put(sfx, record_scratch(0.35), at("s7", 1))
put(sfx, voice(lambda t: 300 + 0 * t, 0.12, (500, 900), 0.08, 0.2), at("s7", 24))   # yutkunma
put(sfx, whoosh(0.3, 300, 2500, 0.2), at("s7", 41))
put(sfx, thump(90, 0.5, 0.3), at("s7", 49))
put(sfx, tap(0.3), at("s7", 52))
for f in range(56, 72, 6):
    put(sfx, tap(0.08), at("s7", f))
put(sfx, giggle(7, 650, 0.16), at("s7", 51))
for i, f in enumerate((523.3, 659.3, 784.0, 1046.5)):
    put(music, celesta(f, 0.09, 1.2), at("s7", 50) + i * 0.16)

# ---------------------------------------------------------------- son işlem
def reverb(x, wet=0.18):
    ir = np.zeros(int(0.9 * SR)); ir[0] = 1
    taps = rng.uniform(0.01, 0.9, 60)
    for d in taps:
        ir[int(d * SR)] += rng.uniform(-1, 1) * 0.35 * np.exp(-d * 5)
    y = np.fft.irfft(np.fft.rfft(x, len(x) + len(ir)) * np.fft.rfft(ir, len(x) + len(ir)))[: len(x)]
    return x * (1 - wet) + y * wet


mix = reverb(music, 0.25) * 0.9 + reverb(sfx, 0.12)
mix = np.tanh(mix * 1.4) / np.tanh(1.4)
mix *= adsr(len(mix), 0.005, 0.25)
mix = mix / np.max(np.abs(mix)) * 0.89
L = mix
Rr = np.roll(mix, 180) * 0.97
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "render", "terlik_ses.wav")
with wave.open(out, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.stack([L, Rr], 1) * 32767).astype(np.int16).tobytes())
print(out)
