# Renders the 30 s vertical picture (no text, no final grade) to raw frames on stdout.
# Each shot: real footage -> sub-pixel camera move (push-in / drift) -> per-shot exposure & white balance.
import cv2, numpy as np, subprocess, sys

W, H, FPS = 1080, 1920, 30
TOTAL = 30.0
XF = 0.22   # half crossfade at scene boundaries (s)

def ease(k): return k*k*(3-2*k)

# (t0, t1, src, ss, focus_start, focus_end, zoom_start, zoom_end, exposure, wb(b,g,r), sat, xfade_in)
SHOTS = [
 # (t0, t1, src, ss, focus0, focus1, zoom0, zoom1, exposure, wb(b,g,r), sat, xfade_in, speed)
 (0.00, 2.40, 'px/6457022.mp4',  0.0, (.50,.52), (.52,.44), 1.00, 1.10, 1.05, (.88,1.0,1.08), .80, False, 1.0),
 (2.40, 5.00, 'px/9737820.mp4',  0.5, (.44,.40), (.44,.39), 1.30, 1.45, 1.05, (.90,1.0,1.08), .75, False, 3.2),
 (5.00, 6.60, 'px/4493603.mp4',  6.0, (.47,.72), (.48,.71), 1.00, 1.08, .62, (.90,1.0,1.10), .50, True, 1.0),
 (6.60, 8.40, 'px/15447829.mp4', 4.0, (.56,.43), (.56,.42), 1.20, 1.50, 1.00, (.90,1.0,1.06), .75, False, 1.0),
 (8.40, 11.6, 'px/7081456.mp4',  4.6, (.66,.32), (.66,.30), 1.10, 1.22, .68, (.88,1.0,1.10), .55, False, 1.0),
 (11.6, 13.4, 'px/7592608.mp4', 12.0, (.50,.36), (.50,.34), 1.00, 1.10, .75, (.90,1.0,1.08), .60, True, 1.0),
 (13.4, 15.9, 'px/6095009.mp4',  3.7, (.54,.54), (.54,.53), 1.00, 1.08, .78, (.90,1.0,1.08), .60, False, 1.0),
 (15.9, 18.2, 'px/4147615.mp4',  1.05,(.53,.45), (.53,.43), 1.20, 1.35, .72, (.90,1.0,1.08), .60, False, 1.0),
 (18.2, 20.6, 'px/7691953.mp4',  6.3, (.50,.45), (.50,.44), 1.00, 1.10, .70, (.88,1.0,1.10), .60, True, 1.0),
 (20.6, 23.2, 'px/5668810.mp4',  0.3, (.50,.55), (.50,.53), 1.05, 1.18, .95, (.90,1.0,1.06), .75, False, 1.0),
 (23.2, 30.0, 'px/9737820.mp4',  6.0, (.44,.47), (.44,.41), 1.10, 1.60, 1.05, (.90,1.0,1.08), .75, True, 1.6),
]

class Reader:
    def __init__(self, path, ss, dur, speed=1.0):
        self.path = path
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
        b = self.p.stdout.read(self.w*self.h*3)
        if len(b) == self.w*self.h*3:
            self.last = np.frombuffer(b, np.uint8).reshape(self.h, self.w, 3)
        return self.last

def frame_for(shot, rd, t):
    t0, t1, src, ss, f0, f1, z0, z1, ex, wb, sat, _, _sp = shot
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
        if t < 0.25: img = img * (t/0.25)
        if t >= 29.0: img = img * max(0.0, 1 - (t-29.0)/0.40)
        o.write((np.clip(img, 0, 1)*255).astype(np.uint8).tobytes())
        if i % 60 == 0: print(f'frame {i}/{N}', file=sys.stderr, flush=True)

main()
