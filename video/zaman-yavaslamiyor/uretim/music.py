# Tense procedural score for "Zaman yavaşlamıyor": sub drone, ticking clock that slows with the hook,
# heartbeat in the fall, glitchy flicker texture under the digits, a dead stop at "Hiçbiri okuyamadı",
# then rebuild and a final rise with a hard cut. Writes music.wav and sfx.wav.
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 48000; DUR = 30.0; CUT = 29.35
t = np.arange(int(SR*DUR))/SR; N = len(t)
rng = np.random.default_rng(21)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b): return sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), x)
def env(p): xs, ys = zip(*p); return np.interp(t, xs, ys)
ir_t = np.arange(int(2.2*SR))/SR
IR = lp(rng.standard_normal(len(ir_t)), 4500)*np.exp(-ir_t*2.6)
def verb(x, wet):
    y = fftconvolve(x, IR)[:len(x)]; y *= np.abs(x).max()/(np.abs(y).max()+1e-9); return x*(1-wet)+y*wet
def place(buf, s, at, g=1.0):
    i = int(at*SR); n = min(len(s), N-i)
    if n > 0: buf[i:i+n] += s[:n]*g

SILENT = (19.55, 20.15)      # dead stop around "Hiçbiri okuyamadı" -> black frame

# drone: low C minor cluster
drone = sum(a*np.sin(2*np.pi*f*t + .4*np.sin(2*np.pi*.06*t+f)) for f, a in [(32.7, 1), (49.0, .5), (65.4, .35), (77.8, .2)])
drone = lp(drone, 180)*env([(0, .5), (5, .6), (11, .75), (18, .9), (19.5, .9), (20.2, .3), (22, .6), (26, .7), (28.55, .7), (CUT, 1)])

# high glassy pad (tension), detuned minor second
pad = np.zeros(N)
for f in (523.25, 554.37, 783.99):
    pad += np.sin(2*np.pi*f*t + 2*np.sin(2*np.pi*.3*t))
pad = lp(pad, 2500)*.018*env([(0, 0), (1.5, .6), (11, .8), (18.5, 1.0), (19.5, 1.0), (20.2, 0), (21, .4), (25, .65), (28.55, .65), (CUT, 1.3)])

# clock ticks: regular, then stretching apart during "zamanın yavaşladığını" (3.2-5.6)
def tick(g=1.0, f=2600):
    n = int(.05*SR); tt = np.arange(n)/SR
    return (bp(rng.standard_normal(n), f*.6, f*1.4)*np.exp(-tt*120) + np.sin(2*np.pi*f*tt)*np.exp(-tt*200)*.4)*g
ticks = np.zeros(N)
tt0 = 0.3; interval = 0.5
while tt0 < 5.6:
    place(ticks, tick(.6 if tt0 < 3 else .8), tt0)
    if tt0 > 3.0: interval *= 1.38                     # time "slowing"
    tt0 += interval
for at in np.arange(20.15, 21.9, 0.5): place(ticks, tick(.5, 2200), at)   # "zaman yavaşlamıyor": steady again

# heartbeat during the experiment and the fall
hb = np.zeros(N)
def thump(g):
    n = int(.35*SR); tt = np.arange(n)/SR
    return np.sin(2*np.pi*(48+30*np.exp(-tt*30))*tt)*np.exp(-tt*11)*g
bpm_t = 5.6
while bpm_t < 19.5:
    rate = np.interp(bpm_t, [5.6, 11, 19.5], [0.95, 0.62, 0.48])
    place(hb, thump(.9), bpm_t); place(hb, thump(.55), bpm_t+.2); bpm_t += rate

# flicker texture under the digits (11-19.5): fast granular clicks at 60 Hz with jitter
fl = np.zeros(N)
for at in np.arange(11.0, 19.5, 1/60):
    if rng.random() < .7: place(fl, tick(.08*(1 + (at > 16)*0.8), rng.uniform(3000, 6000)), at + rng.uniform(0, .004))

# whoosh for the fall (9.3)
n = int(1.8*SR); tw = np.linspace(0, 1, n)
whoosh = bp(rng.standard_normal(n), 200, 3000)*np.sin(np.pi*tw)**2*.25
wz = np.zeros(N); place(wz, whoosh, 9.25)

# soft impact into the black frame
imp = np.zeros(N); n = int(1.5*SR); ti = np.arange(n)/SR
place(imp, np.sin(2*np.pi*(60*np.exp(-ti*2)+25)*ti)*np.exp(-ti*3)*.9 + lp(rng.standard_normal(n), 400)*np.exp(-ti*20)*.4, 19.5)

# final rise
r = env([(0, 0), (25.4, 0), (28.0, .22), (28.6, .26), (CUT, 1)])**2.2
rise = bp(rng.standard_normal(N), 400, 7000)*.07*r + .05*np.sin(2*np.pi*(110*np.clip(t-25.4, 0, None)+28*np.clip(t-25.4, 0, None)**2))*r

mix = drone*.32 + pad + verb(ticks, .3)*.55 + hb*.5 + fl*.6 + wz + rise
gate = np.ones(N); a, b = int(SILENT[0]*SR), int(SILENT[1]*SR)
gate[a:b] = 0; f = int(.03*SR); gate[a-f:a] = np.linspace(1, 0, f); gate[b:b+f] = np.linspace(0, 1, f)
mix = mix*gate + imp*.6        # impact rings into the silence
mix *= env([(0, 1), (25.5, 1), (25.85, .38), (28.5, .38), (28.72, 1), (30, 1)])   # clear room for the last line
mix[int(CUT*SR):] = 0; k = int(CUT*SR); mix[k-200:k] *= np.linspace(1, 0, 200)
mix = np.tanh(mix*1.4)/1.4; mix = mix/np.abs(mix).max()*.88
wavfile.write('music.wav', SR, (np.stack([mix, np.roll(mix, 240)], 1)*32767).astype(np.int16))
sfx = lp(rng.standard_normal(N), 900)*.004; sfx[int(CUT*SR):] = 0
wavfile.write('sfx.wav', SR, (np.stack([sfx, sfx], 1)*32767).astype(np.int16))
print('ok')
