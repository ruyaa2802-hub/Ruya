# Clean, tonal-only score for the earthquake video (no noise layers, no foley, per request).
# Calm and serious: soft pad in D minor -> F major lift at the end, sparse piano, tonal swell + hard cut.
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 48000; DUR = 30.0; CUT = 29.25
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

chords = [(0, [130.81, 164.81, 196.0, 246.94]),          # Cmaj7
          (3.5, [110.0, 164.81, 220.0, 261.63]),          # Am (1874)
          (7.9, [87.31, 174.61, 220.0, 261.63, 329.63]),  # Fmaj7 (1922)
          (12.4, [98.0, 196.0, 246.94, 293.66]),          # G (montage)
          (16.7, [110.0, 164.81, 220.0, 261.63]),         # Am
          (19.4, [87.31, 174.61, 220.0, 261.63, 329.63]), # Fmaj7 (2025)
          (23.4, [130.81, 196.0, 261.63, 329.63, 392.0])] # C (hope)
pad = np.zeros(N)
for i, (st, notes) in enumerate(chords):
    en = chords[i+1][0] if i+1 < len(chords) else DUR
    w = np.clip((t-st+.9)/1.8, 0, 1)*np.clip((en-t+.9)/1.8, 0, 1)
    for f in notes:
        for d in (-.5, .5):
            pad += w*(np.sin(2*np.pi*(f+d)*t + rng.uniform(0, 6)) + .25*np.sin(2*np.pi*2*(f+d)*t))
pad = lp(pad, 1500)*.02*env([(0, 0), (1.5, .75), (25, .8), (27, 1.0), (CUT, 1.35)])

def note(f, at, g):
    n = int(3*SR); tt = np.arange(n)/SR
    s = sum(np.sin(2*np.pi*f*k*tt)*np.exp(-tt*(2.4+k*1.4))/k**1.4 for k in range(1, 6))
    out = np.zeros(N); place(out, s*np.minimum(1, tt/.005), at, g); return out
mot = [(659.26, 0.3), (587.33, 0.9), (523.25, 1.5), (493.88, 2.4), (523.25, 3.6), (440, 4.2), (392, 4.8), (440, 6.0), (523.25, 7.9), (493.88, 8.5), (440, 9.1), (349.23, 10.3), (392, 11.5), (587.33, 12.5), (493.88, 13.1), (587.33, 13.7), (659.26, 14.8), (587.33, 15.4), (493.88, 16.0), (523.25, 16.8), (440, 17.4), (523.25, 18.0), (659.26, 19.5), (698.46, 20.7), (659.26, 21.9), (523.25, 23.1), (659.26, 23.6), (783.99, 24.8), (659.26, 26.0), (523.25, 27.2), (659.26, 28.2)]
piano = verb(sum(note(f, a, 1) for f, a in mot)*.06, .4)

# tonal swell in the last second, then hard cut
r = env([(0, 0), (28.4, 0), (CUT, 1)])**2
swell = sum(np.sin(2*np.pi*f*t) for f in (261.63, 329.63, 392.0, 523.25))*.03*r

mix = pad + piano + swell
mix[int(CUT*SR):] = 0; k = int(CUT*SR); mix[k-300:k] *= np.linspace(1, 0, 300)
mix = mix/np.abs(mix).max()*.8
wavfile.write('music.wav', SR, (np.stack([mix, np.roll(mix, 300)], 1)*32767).astype(np.int16))
wavfile.write('sfx.wav', SR, np.zeros((N, 2), np.int16))        # no background effects
print('ok')
