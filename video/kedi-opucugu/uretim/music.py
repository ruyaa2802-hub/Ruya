# Warm, intimate procedural score for the cat film: Fmaj7 drone/pad, sparse felt-piano motif,
# soft swells on scene changes, final swell with a hard cut. Also writes sfx.wav (purr, room tone).
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 48000; DUR = 30.0; CUT = 29.35
t = np.arange(int(SR*DUR))/SR
rng = np.random.default_rng(11)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def bp(x, a, b): return sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), x)
def env(p): xs, ys = zip(*p); return np.interp(t, xs, ys)
ir_t = np.arange(int(2.8*SR))/SR
IR = lp(rng.standard_normal(len(ir_t)), 5000) * np.exp(-ir_t*2.0)
def verb(x, wet): y = fftconvolve(x, IR)[:len(x)]; y /= np.abs(y).max()+1e-9; return x*(1-wet) + y*wet*np.abs(x).max()*1.2

# drone F1/C2
drone = sum(a*np.sin(2*np.pi*f*t + .3*np.sin(2*np.pi*.05*t+f)) for f, a in [(43.65, 1), (65.41, .5), (87.31, .3)])
drone = lp(drone, 200) * env([(0, 0), (1.2, .5), (24, .55), (27, .7), (CUT, .85)])

# pad Fmaj7 -> Dm9 -> Bbmaj7 -> Fmaj7(add9)
chords = [(0, [174.61, 220.0, 261.63, 329.63]), (11.6, [146.83, 220.0, 261.63, 329.63]),
          (18.2, [116.54, 174.61, 220.0, 293.66]), (23.2, [174.61, 220.0, 261.63, 392.0])]
pad = np.zeros_like(t)
for i, (st, notes) in enumerate(chords):
    en = chords[i+1][0] if i+1 < len(chords) else DUR
    w = np.clip((t-st+0.8)/1.6, 0, 1) * np.clip((en-t+0.8)/1.6, 0, 1)
    for f in notes:
        for d in (-.6, .6):
            pad += w*sum(np.sin(2*np.pi*(f+d)*k*t + rng.uniform(0, 6))/k**1.6 for k in (1, 2, 3))
pad = lp(pad, 1400) * .035 * env([(0, 0), (2, .7), (5, .8), (23, .8), (26, 1), (CUT, 1.25)])

# felt piano motif (sparse)
def note(f, at, g=1.0, dec=2.2):
    out = np.zeros_like(t); i = int(at*SR); n = int(3.5*SR); tt = np.arange(n)/SR
    s = sum(np.sin(2*np.pi*f*k*tt)*np.exp(-tt*(dec+k*1.3))/k**1.3 for k in range(1, 6))
    s *= np.minimum(1, tt/0.006); e = min(len(t), i+n); out[i:e] = s[:e-i]*g; return out
mot = [(523.25, 0.4), (440.0, 1.3), (392.0, 2.6), (349.23, 4.4),
       (523.25, 5.5), (587.33, 7.2), (440.0, 8.9),
       (440.0, 11.9), (392.0, 13.6), (349.23, 15.2), (293.66, 16.8),
       (349.23, 18.6), (392.0, 20.4), (440.0, 22.0),
       (523.25, 23.6), (440.0, 25.0), (392.0, 26.3), (349.23, 27.6), (261.63, 28.6)]
piano = sum(note(f, a, .9 if a < 23 else 1.0) for f, a in mot)
piano = lp(piano, 3500) * .07

# soft swells (reverse-noise breaths) into scene changes
sw = np.zeros_like(t)
for at in (5.0, 11.6, 18.2, 23.2):
    n = int(1.4*SR); i = int(at*SR) - n; tt = np.linspace(0, 1, n)
    sw[i:i+n] += bp(rng.standard_normal(n), 300, 2500) * tt**3 * .05
# final rise
r = env([(0, 0), (26.8, 0), (CUT, 1)])**2
rise = bp(rng.standard_normal(len(t)), 500, 6000)*.05*r + .03*np.sin(2*np.pi*(349.23*np.clip(t-26.8, 0, None) + 30*np.clip(t-26.8, 0, None)**2))*r

mix = drone*.28 + pad + verb(piano, .45) + sw + rise
mix[int(CUT*SR):] = 0; k = int(CUT*SR); mix[k-200:k] *= np.linspace(1, 0, 200)
mix = np.tanh(mix*1.3)/1.3; mix = mix/np.abs(mix).max()*.85
wavfile.write('music.wav', SR, (np.stack([mix, np.roll(mix, 300)], 1)*32767).astype(np.int16))

# ---- SFX: purr + room tone
def purr(dur, at, g):
    n = int(dur*SR); tt = np.arange(n)/SR
    rate = 26 + 2*np.sin(2*np.pi*.4*tt)                         # ~26 Hz laryngeal pulses
    pulses = np.clip(np.sin(2*np.pi*np.cumsum(rate)/SR), 0, 1)**4
    breath = 0.55 + 0.45*np.sin(2*np.pi*tt/1.9)**2               # inhale/exhale cycle
    body = lp(rng.standard_normal(n), 380) * pulses * breath
    e = np.minimum(1, tt/0.6) * np.minimum(1, (dur-tt)/0.6)
    out = np.zeros(len(t)); i = int(at*SR); out[i:i+n] = body*e*g; return out
sfx = purr(5.6, 20.4, .55) + purr(6.2, 23.0, .45)
sfx += purr(2.6, 2.4, .25)
room = lp(rng.standard_normal(len(t)), 900)*.006
sfx += room
sfx[int(CUT*SR):] = 0
sfx = sfx/np.abs(sfx).max()*.5
wavfile.write('sfx.wav', SR, (np.stack([sfx, sfx], 1)*32767).astype(np.int16))
print('ok')
