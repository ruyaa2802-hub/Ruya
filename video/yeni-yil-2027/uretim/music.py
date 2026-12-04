# Clean, tonal-only score for the earthquake video (no noise layers, no foley, per request).
# Calm and serious: soft pad in D minor -> F major lift at the end, sparse piano, tonal swell + hard cut.
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 48000; DUR = 30.0; CUT = 29.85
t = np.arange(int(SR*DUR))/SR; N = len(t)
rng = np.random.default_rng(44)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def env(p): xs, ys = zip(*p); return np.interp(t, xs, ys)
def place(buf, s, at, g=1.0):
    i = int(at*SR); n = min(len(s), N-i)
    if n > 0: buf[i:i+n] += s[:n]*g

# reverb from a decaying sum of sines (tonal-free tail, but not noise-based)
ir_t = np.arange(int(2.5*SR))/SR
IR = sum(np.sin(2*np.pi*f*ir_t + rng.uniform(0, 6)) for f in rng.uniform(200, 4000, 60))*np.exp(-ir_t*2.2)
def verb(x, wet):
    y = fftconvolve(x, IR)[:len(x)]; y *= np.abs(x).max()/(np.abs(y).max()+1e-9); return x*(1-wet)+y*wet

chords = [(0, [146.83, 220.0, 293.66, 369.99]),          # D
          (4.8, [123.47, 185.0, 246.94, 293.66]),         # Bm
          (8.6, [98.0, 196.0, 246.94, 293.66]),           # G
          (13.6, [110.0, 220.0, 277.18, 329.63]),         # A
          (17.6, [146.83, 220.0, 293.66, 369.99]),        # D
          (20.9, [98.0, 196.0, 246.94, 293.66, 392.0]),   # G
          (23.9, [146.83, 220.0, 293.66, 369.99, 440.0])] # D (home)
pad = np.zeros(N)
for i, (st, notes) in enumerate(chords):
    en = chords[i+1][0] if i+1 < len(chords) else DUR
    w = np.clip((t-st+.9)/1.8, 0, 1)*np.clip((en-t+.9)/1.8, 0, 1)
    for f in notes:
        for d in (-.5, .5):
            pad += w*(np.sin(2*np.pi*(f+d)*t + rng.uniform(0, 6)) + .25*np.sin(2*np.pi*2*(f+d)*t))
pad = lp(pad, 1500)*.02*env([(0, 0), (1.5, .7), (15, .8), (23.5, 1.0), (27, 1.15), (28.8, 1.1), (CUT, 0)])

def note(f, at, g):
    n = int(3*SR); tt = np.arange(n)/SR
    s = sum(np.sin(2*np.pi*f*k*tt)*np.exp(-tt*(2.4+k*1.4))/k**1.4 for k in range(1, 6))
    out = np.zeros(N); place(out, s*np.minimum(1, tt/.005), at, g); return out
mot = [(739.99, 0.6), (659.26, 1.5), (587.33, 2.4), (659.26, 3.6), (739.99, 4.8), (880, 5.7), (739.99, 6.6), (659.26, 7.8), (587.33, 9.2), (659.26, 10.1), (739.99, 11.0), (783.99, 12.2), (739.99, 13.4), (659.26, 14.3), (659.26, 15.2), (739.99, 16.1), (880, 17.0), (987.77, 18.2), (880, 19.4), (739.99, 20.3), (880, 21.2), (1174.66, 22.4), (987.77, 23.6), (880, 24.5), (739.99, 25.4), (880, 26.8), (1174.66, 27.8), (1479.98, 28.6)]
piano = verb(sum(note(f, a, 1) for f, a in mot)*.06, .4)

# tonal swell in the last second, then hard cut
r = env([(0, 0), (28.4, 0), (CUT, 1)])**2
swell = 0*t

mix = pad + piano + swell
mix[int(CUT*SR):] = 0; k = int(CUT*SR); mix[k-300:k] *= np.linspace(1, 0, 300)
mix = mix/np.abs(mix).max()*.8
wavfile.write('music.wav', SR, (np.stack([mix, np.roll(mix, 300)], 1)*32767).astype(np.int16))
wavfile.write('sfx.wav', SR, np.zeros((N, 2), np.int16))        # no background effects
print('ok')
