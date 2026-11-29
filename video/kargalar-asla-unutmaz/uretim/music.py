# Procedural low-frequency cinematic score: drone + wind + impacts + final riser with hard cut.
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

SR = 48000
DUR = 30.0
CUT = 29.15          # music cuts abruptly here (during the black-out)
t = np.arange(int(SR * DUR)) / SR
rng = np.random.default_rng(7)

def lp(x, f, o=4): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def env(points):
    xs, ys = zip(*points); return np.interp(t, xs, ys)

# --- Drone: D minor cluster, slowly detuned, very low
drone = np.zeros_like(t)
for f, a in [(36.71, 1.0), (55.0, .55), (73.42, .35), (87.31, .18), (110.0, .08)]:
    for d in (-0.15, 0.0, 0.17):
        ph = rng.uniform(0, 2*np.pi)
        drone += a * np.sin(2*np.pi*(f+d)*t + ph + 0.4*np.sin(2*np.pi*0.07*t))
drone = lp(drone, 260)
drone *= env([(0,0),(1.5,.55),(10,.6),(11,.75),(18,.8),(24,.7),(26,.85),(CUT,1.0)])

# --- Dark pad (filtered saw-ish via harmonics), enters scene 3
pad = np.zeros_like(t)
for f in (146.83, 174.61, 220.0):          # D3 F3 A3 (minor)
    for k in range(1, 7):
        pad += np.sin(2*np.pi*f*k*t + rng.uniform(0, 6.28)) / k
pad = lp(pad, 900) * 0.05
pad *= env([(0,0),(10.5,0),(13,.6),(18,.7),(23.5,.4),(25,.5),(CUT,1.0)])

# --- Wind: filtered noise with slow gusts
noise = rng.standard_normal(len(t))
wind = bp(noise, 180, 1400) * 0.06
gust = 0.6 + 0.4*np.sin(2*np.pi*0.11*t) * np.sin(2*np.pi*0.037*t + 1)
wind *= gust * env([(0,.9),(5,.8),(11,.5),(18,.6),(24,.35),(30,.3)])

# --- Sub impacts on scene changes (boom = pitched-down sine + noise click)
def boom(at, gain=1.0, f0=70, f1=28, length=2.2):
    out = np.zeros_like(t); i0 = int(at*SR); n = int(length*SR)
    tt = np.arange(n)/SR
    f = f1 + (f0-f1)*np.exp(-tt*6)
    s = np.sin(2*np.pi*np.cumsum(f)/SR) * np.exp(-tt*2.2)
    s += lp(rng.standard_normal(n), 300) * np.exp(-tt*25) * 0.6
    end = min(len(t), i0+n); out[i0:end] = s[:end-i0] * gain
    return out
impacts = boom(0.05, .9) + boom(5.0, .55) + boom(11.0, .7) + boom(18.0, .6) + boom(24.0, .9, 60, 24, 3.0)

# --- Heartbeat-like low pulse in scene 4 (tension)
pulse = np.zeros_like(t)
for b in np.arange(18.6, 23.8, 0.86):
    pulse += boom(b, .22, 55, 35, .5) + boom(b+0.22, .14, 55, 35, .4)

# --- Final riser: rising filtered noise + shepard-ish tone 26 -> CUT
r = env([(0,0),(25.8,0),(CUT,1.0)])**2
riser = bp(noise, 400, 5000) * 0.09 * r
rt = np.clip(t-25.8, 0, None)
riser += 0.05 * np.sin(2*np.pi*(110*rt + 40*rt**2)) * r

mix = drone*0.32 + pad + wind + impacts*0.5 + pulse*0.6 + riser
mix[int(CUT*SR):] = 0.0                       # abrupt cut
# tiny 4ms fade at the cut to avoid a click, still reads as a hard stop
k = int(CUT*SR); fade = int(0.004*SR); mix[k-fade:k] *= np.linspace(1, 0, fade)
mix = np.tanh(mix*1.4)/1.4
mix /= np.max(np.abs(mix)) + 1e-9
mix *= 0.89
st = np.stack([mix, np.roll(mix, 240)*0.97], 1)   # slight stereo width
wavfile.write('music.wav', SR, (st*32767).astype(np.int16))
print('ok')
