# Builds the SFX/ambience stem (30 s stereo): real crow calls, rain, flock bed, synthesized wing beats.
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve, resample

SR = 48000; N = int(30*SR)
out = np.zeros((N, 2))
rng = np.random.default_rng(3)

def load(p):
    sr, x = wavfile.read(p); x = x.astype(np.float64) / 32768
    if x.ndim > 1: x = x.mean(1)
    return x
def seg(x, a, b): return x[int(a*SR):int(b*SR)].copy()
def fade(x, fi=0.02, fo=0.05):
    n = len(x); i = int(fi*SR); o = int(fo*SR)
    x[:i] *= np.linspace(0, 1, i); x[n-o:] *= np.linspace(1, 0, o); return x
def hp(x, f): return sosfilt(butter(2, f, 'high', fs=SR, output='sos'), x)
def lp(x, f): return sosfilt(butter(2, f, 'low', fs=SR, output='sos'), x)
ir_t = np.arange(int(1.6*SR))/SR
IR = rng.standard_normal(len(ir_t)) * np.exp(-ir_t*3.2); IR = lp(IR, 4000); IR /= np.abs(IR).sum()**0.5*8
def verb(x, wet=0.35): return x*(1-wet) + fftconvolve(x, IR)[:len(x)]*wet*6
def place(x, at, gain=1.0, pan=0.0, length=None):
    i = int(at*SR); n = min(len(x), N-i)
    if n <= 0: return
    l = np.cos((pan+1)*np.pi/4); r = np.sin((pan+1)*np.pi/4)
    out[i:i+n, 0] += x[:n]*gain*l*1.41; out[i:i+n, 1] += x[:n]*gain*r*1.41
def pitch(x, f): return resample(x, int(len(x)/f))

c1 = hp(load('sfx/c1.wav'), 250)
caw_a = fade(seg(c1, 6.4, 8.0))
caw_b = fade(seg(c1, 12.7, 14.7))
caw_g = fade(seg(c1, 6.35, 8.15), 0.005, 0.1)   # synced with shot G (src 23.25 -> 14.0 s)
flock = load('sfx/6351356.wav'); rain = load('sfx/4323285.wav')

# S1: distant single call as the rook watches
place(verb(fade(seg(c1, 23.25, 25.35)), .55), 2.5, 0.55, -0.3)
# S3: flock bed + synced alarm call + answers from other crows
fb = fade(seg(flock, 2.0, 9.4), 0.6, 0.8); place(lp(fb, 6000), 10.8, 0.45)
place(caw_g, 14.0, 1.0, 0.0)
place(verb(pitch(caw_b, 1.08), .5), 15.9, 0.55, 0.55)
place(verb(pitch(caw_a, 0.93), .6), 16.7, 0.45, -0.6)
place(verb(pitch(caw_b, 1.15), .7), 17.3, 0.30, 0.3)
# S4: calls echo across the city
place(verb(pitch(caw_a, 0.97), .75), 18.9, 0.35, 0.7)
place(verb(pitch(caw_b, 1.04), .75), 22.4, 0.30, -0.7)
# S5: rain ambience
rn = fade(seg(rain, 3.0, 9.4), 0.5, 0.01)
rn[int((29.15-23.6)*SR):] *= 0.0                    # cut with the music
place(rn, 23.6, 0.42)

# Wing beats: noise bursts shaped per flap
def wings(dur, rate=6.5, gain=1.0):
    n = int(dur*SR); t = np.arange(n)/SR
    flap = np.clip(np.sin(2*np.pi*rate*t), 0, 1)**3
    nz = sosfilt(butter(2, [300, 2600], 'band', fs=SR, output='sos'), rng.standard_normal(n))
    e = np.minimum(1, t/0.05) * np.exp(-t*1.1)
    return nz*flap*e*gain
place(wings(1.2, 6.0, .35), 0.55, 0.6, -0.4)      # crow crossing the skyline
place(wings(1.4, 7.0, .5), 16.4, 0.7, 0.4)        # birds shifting in the tree
place(wings(1.5, 6.5, .55), 21.55, 0.85, 0.2)       # crow leaves the wire

out = np.clip(out, -1, 1)
wavfile.write('sfx.wav', SR, (out*32767).astype(np.int16))
print('ok', np.abs(out).max())
