# Renders the 30 s vertical picture (no text, no final grade) to raw frames on stdout.
# Each shot: real footage -> sub-pixel camera move (push-in / drift) -> per-shot exposure & white balance.
import cv2, numpy as np, subprocess, sys

W, H, FPS = 1080, 1920, 30
TOTAL = 30.0
XF = 0.22   # half crossfade at scene boundaries (s)

def ease(k): return k*k*(3-2*k)

# (t0, t1, src, ss, focus_start, focus_end, zoom_start, zoom_end, exposure, wb(b,g,r), sat, xfade_in)
SHOTS = [
 # (t0, t1, src, ss, focus0, focus1, zoom0, zoom1, exposure, wb(b,g,r), sat, xfade_in, speed, fx)
 (0.00, 1.90, '../yil2/px/5914895.mp4',  3.0, (.45,.45), (.45,.42), 1.00, 1.10, 1.00, (1.0,1.0,1.0), 1.0, False, 1.0, ''),
 (1.90, 3.50, '../yil2/px/6171337.mp4',  5.0, (.50,.50), (.50,.48), 1.00, 1.06, 1.00, (1.0,1.0,1.0), 1.0, False, 1.0, ''),
 (3.50, 4.90, '../yil2/px/10833065.mp4', 4.0, (.50,.55), (.50,.52), 1.00, 1.08, 1.70, (.96,1.0,1.03), 1.0, False, 1.0, ''),
 (4.90, 7.00, '../yil2/px/5727551.mp4',  1.0, (.50,.45), (.50,.40), 1.00, 1.06, 1.00, (.96,1.0,1.03), 1.0, True, 1.0, ''),
 (7.00, 8.70, '../yil2/px/6156216.mp4',  6.0, (.42,.50), (.42,.48), 1.10, 1.18, 1.00, (.96,1.0,1.03), 1.0, False, 1.0, ''),
 (8.70, 10.5, '../yil2/px/10529564.mp4', 3.0, (.50,.55), (.50,.52), 1.00, 1.06, 1.00, (.96,1.0,1.03), 1.0, True, 1.0, ''),
 (10.5, 12.2, '../yil2/px/3125200.mp4',  6.3, (.66,.50), (.70,.48), 1.05, 1.12, .95, (1.0,1.0,1.0), 1.0, False, 1.0, ''),
 (12.2, 13.8, '../yil2/px/7481862.mp4',  9.0, (.50,.55), (.50,.52), 1.00, 1.06, .95, (1.0,1.0,1.0), 1.0, False, 1.0, ''),
 (13.8, 15.8, '../yil2/px/3266556.mp4',  3.0, (.42,.55), (.46,.52), 1.00, 1.10, 1.00, (1.0,1.0,1.0), 1.0, True, 1.0, ''),
 (15.8, 17.7, '../yil2/px/6171338.mp4',  8.0, (.50,.50), (.50,.48), 1.00, 1.08, 1.00, (1.0,1.0,1.0), 1.0, False, 1.0, ''),
 (17.7, 19.2, '../yil2/px/10529487.mp4', 4.0, (.50,.50), (.50,.47), 1.00, 1.06, 1.00, (.96,1.0,1.03), 1.0, True, 1.0, ''),
 (19.2, 20.9, '../yil2/px/3683319.mp4',  2.0, (.45,.50), (.47,.48), 1.05, 1.12, .95, (1.0,1.0,1.0), 1.0, False, 1.0, ''),
 (20.9, 23.9, 'px/17604846.mp4', 2.0, (.42,.45), (.71,.55), 1.00, 1.04, .95, (1.0,1.0,1.0), .95, True, 1.0, ''),
 (23.9, 30.0, 'px/14440449.mp4', 4.0, (.55,.45), (.52,.42), 1.00, 1.12, 1.00, (1.0,1.0,1.0), 1.0, True, 1.0, ''),
]

class Reader:
    def __init__(self, path, ss, dur, speed=1.0):
        self.path = path
        if path == 'BLACK':
            self.p = None; self.w, self.h = W, H
            self.last = np.zeros((H, W, 3), np.uint8); return
        if path == 'S5':
            self.p = subprocess.Popen(['python3', 's5.py'], stdout=subprocess.PIPE)
            self.w, self.h = W, H
        else:
            info = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries',
                                   'stream=width,height', '-of', 'csv=p=0', path], capture_output=True, text=True).stdout
            w, h = map(int, info.strip().split('\n')[0].split(','))
            sc = min(1.0, 2160 / max(w, h)) if max(w, h) > 2160 else 1.0
            self.w, self.h = int(w*sc)//2*2, int(h*sc)//2*2
            self.p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', str(ss), '-t', str(dur*speed+1), '-i', path,
                '-vf', f'setpts=PTS/{speed},fps={FPS},scale={self.w}:{self.h}:flags=lanczos', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'],
                stdout=subprocess.PIPE)
        self.last = None
    def next(self):
        if self.p is None: return self.last
        b = self.p.stdout.read(self.w*self.h*3)
        if len(b) == self.w*self.h*3:
            self.last = np.frombuffer(b, np.uint8).reshape(self.h, self.w, 3)
        return self.last

def frame_for(shot, rd, t):
    t0, t1, src, ss, f0, f1, z0, z1, ex, wb, sat, _, _sp, efx = shot
    img = rd.next()
    if src == 'S5':
        out = img.astype(np.float32)/255
    else:
        k = ease(np.clip((t - t0) / (t1 - t0), 0, 1))
        z = z0 + (z1-z0)*k
        fx = f0[0] + (f1[0]-f0[0])*k; fy = f0[1] + (f1[1]-f0[1])*k
        sh, sw = rd.h, rd.w
        cover = max(W/sw, H/sh)                     # scale where frame is just covered
        s = cover * z
        cw, ch = W/s, H/s                           # crop size in source px
        cx = np.clip(fx*sw, cw/2, sw - cw/2); cy = np.clip(fy*sh, ch/2, sh - ch/2)
        M = np.float32([[s, 0, W/2 - s*cx], [0, s, H/2 - s*cy]])
        interp = cv2.INTER_AREA if s < 1 else cv2.INTER_LANCZOS4
        out = cv2.warpAffine(img, M, (W, H), flags=interp, borderMode=cv2.BORDER_REFLECT).astype(np.float32)/255
        if s > 1.4:   # restore a little micro-contrast on heavy punch-ins
            bl = cv2.GaussianBlur(out, (0, 0), 1.2); out = np.clip(out + (out-bl)*0.6, 0, 1)
    kk = np.clip((t - t0) / (t1 - t0), 0, 1)
    if efx == 'fadeout': ex = ex * (1 - ease(kk))
    if efx == 'fadein':  ex = ex * ease(min(1.0, (t - t0) / 1.4))
    if efx == 'solar':   # memory fading: colour drains, focus melts, light dies
        sat = sat * (1 - kk)**2.2
        sig = 0.3 + 22 * kk**1.5
        out = cv2.GaussianBlur(out, (0, 0), sig)
        ex = ex * (1 - 0.85 * kk**1.8)
    out = out * ex
    out = out * np.array(wb, np.float32)
    g = out.mean(axis=2, keepdims=True)
    out = g + (out - g) * sat
    return np.clip(out, 0, 1)

def main():
    N = int(TOTAL*FPS)
    readers = {}
    o = sys.stdout.buffer
    for i in range(N):
        t = i / FPS
        layers = []
        for si, sh in enumerate(SHOTS):
            t0, t1 = sh[0], sh[1]
            a0 = t0 - (XF if sh[11] else 0); a1 = t1 + (XF if si+1 < len(SHOTS) and SHOTS[si+1][11] else 0)
            if a0 - 1e-6 <= t < a1:
                if si not in readers:
                    readers[si] = Reader(sh[2], max(0, sh[3] - (XF*sh[12] if sh[11] else 0)), a1 - a0, sh[12])
                w = 1.0
                if sh[11] and t < t0 + XF: w = (t - a0) / (2*XF)
                layers.append((si, w, frame_for(sh, readers[si], t)))
        # blend (later shot over earlier)
        img = layers[0][2]
        for si, w, f in layers[1:]:
            img = img*(1-w) + f*w
        # opening fade-in (0.25 s) and final blackout handled here: fade 28.75->29.15, black after
        if t < 0.15: img = img * (t/0.15)
        if t >= 29.4: img = img * max(0.0, 1 - (t-29.4)/0.5)
        o.write((np.clip(img, 0, 1)*255).astype(np.uint8).tobytes())
        if i % 60 == 0: print(f'frame {i}/{N}', file=sys.stderr, flush=True)

main()
