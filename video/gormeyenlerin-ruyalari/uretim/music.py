# Dreamy procedural score + noise-based sensory foley for "Görmeyenlerin Rüyaları".
# No low tonal pulses (avoid anything that could read as a growl). Writes music.wav and sfx.wav.
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 48000; DUR = 30.0; CUT = 28.95
t = np.arange(int(SR*DUR))/SR; N = len(t)
rng = np.random.default_rng(33)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def env(p): xs, ys = zip(*p); return np.interp(t, xs, ys)
def place(buf, s, at, g=1.0):
    i = int(at*SR); n = min(len(s), N-i)
    if n > 0: buf[i:i+n] += s[:n]*g
ir_t = np.arange(int(3.5*SR))/SR
IR = lp(rng.standard_normal(len(ir_t)), 6000)*np.exp(-ir_t*1.6)
def verb(x, wet):
    y = fftconvolve(x, IR)[:len(x)]; y *= np.abs(x).max()/(np.abs(y).max()+1e-9); return x*(1-wet)+y*wet

BLACK = (8.3, 10.5)

# --- pad: soft Amaj9 / F#m11 / Dmaj9 (no sub-bass)
chords = [(0, [220.0, 277.18, 329.63, 493.88]), (10.5, [185.0, 220.0, 277.18, 329.63, 493.88]),
          (18.4, [146.83, 220.0, 277.18, 329.63, 440.0]), (24.2, [220.0, 277.18, 329.63, 493.88, 659.26])]
pad = np.zeros(N)
for i, (st, notes) in enumerate(chords):
    en = chords[i+1][0] if i+1 < len(chords) else DUR
    w = np.clip((t-st+1.0)/2.0, 0, 1)*np.clip((en-t+1.0)/2.0, 0, 1)
    for f in notes:
        for d in (-.8, .8):
            pad += w*(np.sin(2*np.pi*(f+d)*t + rng.uniform(0, 6)) + .3*np.sin(2*np.pi*2*(f+d)*t))
pad = lp(pad, 1800)*.022
pad *= env([(0, 0), (1.8, .8), (6.6, .8), (8.0, .25), (8.3, .05), (10.3, .05), (11.5, .9), (18, 1), (24, .8), (26, 1), (CUT, 1.3)])

# --- glass bells (sparse, high, reverberant)
def bell(f, at, g):
    n = int(4*SR); tt = np.arange(n)/SR
    s = sum(np.sin(2*np.pi*f*r*tt)*np.exp(-tt*(1.2+r*.8))/r for r in (1, 2.76, 5.4))
    out = np.zeros(N); place(out, s*np.minimum(1, tt/.003), at, g); return out
bells = sum(bell(f, a, g) for f, a, g in [(880, .5, .6), (659.26, 2.2, .5), (987.77, 4.4, .5), (739.99, 6.2, .45),
                                         (880, 11.0, .5), (1108.73, 13.2, .35), (987.77, 15.4, .35), (880, 17.4, .4),
                                         (739.99, 19.0, .45), (659.26, 21.0, .4), (587.33, 23.0, .35),
                                         (880, 24.6, .5), (1108.73, 26.3, .45), (1318.5, 27.6, .4)])
bells = verb(bells*.05, .6)

# --- black section: only a faint high air tone
air = bp(rng.standard_normal(N), 3000, 7000)*.006*env([(0, 0), (8.2, 0), (8.6, 1), (10.2, 1), (10.6, 0), (30, 0)])

r = env([(0, 0), (27.9, 0), (CUT, 1)])**2
rise = bp(rng.standard_normal(N), 800, 8000)*.05*r
mix = pad + bells + air + rise
mix[int(CUT*SR):] = 0; k = int(CUT*SR); mix[k-300:k] *= np.linspace(1, 0, 300)
mix = mix/np.abs(mix).max()*.8
wavfile.write('music.wav', SR, (np.stack([mix, np.roll(mix, 360)], 1)*32767).astype(np.int16))

# ---------------- noise-based foley ----------------
sfx = np.zeros((N, 2))
def put(s, at, g=1.0, pan=0.0):
    i = int(at*SR); n = min(len(s), N-i)
    l = np.cos((pan+1)*np.pi/4)*1.41; rr = np.sin((pan+1)*np.pi/4)*1.41
    sfx[i:i+n, 0] += s[:n]*g*l; sfx[i:i+n, 1] += s[:n]*g*rr
def fade(s, fi, fo):
    n = len(s); a = int(fi*SR); b = int(fo*SR)
    if a: s[:a] *= np.linspace(0, 1, a)
    if b: s[n-b:] *= np.linspace(1, 0, b)
    return s
def rain(dur, density=60):
    n = int(dur*SR); s = hp(lp(rng.standard_normal(n), 7000), 900)*.05      # bed
    for _ in range(int(density*dur)):                                        # droplets on glass
        i = rng.integers(0, n-2000); m = int(rng.uniform(.004, .012)*SR); tt = np.arange(m)/SR
        s[i:i+m] += bp(rng.standard_normal(m), 2500, 9000)*np.exp(-tt*rng.uniform(300, 700))*rng.uniform(.1, .35)
    return s
def rustle(dur, lo=1500, hi=7000, rate=7):   # page / fabric / grass
    n = int(dur*SR); tt = np.arange(n)/SR
    am = np.clip(lp(rng.standard_normal(n), rate)*8, 0, None)
    return bp(rng.standard_normal(n), lo, hi)*am*.25
def pour(dur):                               # liquid stream into a cup
    n = int(dur*SR); tt = np.arange(n)/SR
    s = bp(rng.standard_normal(n), 600, 3500)*(.6+.4*np.sin(2*np.pi*7*tt+np.sin(2*np.pi*1.3*tt)))
    for _ in range(int(25*dur)):             # bubbles
        i = rng.integers(0, n-3000); m = int(.03*SR); u = np.arange(m)/SR
        f0 = rng.uniform(700, 1600)
        s[i:i+m] += np.sin(2*np.pi*(f0+6000*u)*u)*np.exp(-u*90)*.2
    return s*.35
def water_touch(dur):                        # fingers moving in water
    n = int(dur*SR); s = np.zeros(n)
    for _ in range(int(14*dur)):
        i = rng.integers(0, n-4000); m = int(.05*SR); u = np.arange(m)/SR
        f0 = rng.uniform(500, 1200)
        s[i:i+m] += np.sin(2*np.pi*(f0+3000*u)*u)*np.exp(-u*60)*.25
    s += bp(rng.standard_normal(n), 800, 5000)*.03
    return s

put(fade(rain(2.6, 40), 1.4, .3), 10.3, .55, -.2)          # rain emerges from black
put(fade(rain(1.2, 90), .05, .2), 12.45, .9, .1)            # "Sesler"
put(fade(rustle(1.1, 1800, 7500, 6), .05, .25), 13.4, .9, -.2)   # Braille paper under fingertips
put(fade(water_touch(1.2), .05, .3), 14.35, 1.0, .2)       # flowers in water
put(fade(rain(1.2, 25), .05, .25), 15.45, .5, -.3); put(fade(pour(0.8), .05, .25), 15.55, .7, 0)   # tea by the rainy window
put(fade(rustle(1.9, 1200, 6000, 4), .1, .6), 16.55, .7, .3)     # hand through grass
sfx += np.stack([hp(rng.standard_normal(N), 200)*.0015]*2, 1)    # faint room air
b0, b1 = int(BLACK[0]*SR), int(BLACK[1]*SR); sfx[b0:b1] *= 0.15
sfx[int(CUT*SR):] = 0
sfx = sfx/np.abs(sfx).max()*.6
wavfile.write('sfx.wav', SR, (sfx*32767).astype(np.int16))
print('ok')
