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
 (0.00, 2.00, 'px/854406.mp4',   0.5, (.48,.44), (.48,.42), 1.00, 1.12, 1.00, (1.06,1.0,.94), .55, False, 1.0),
 (2.00, 3.60, 'px/6620873.mp4',  9.4, (.45,.50), (.45,.48), 1.10, 1.25, .95, (1.08,1.0,.92), .45, False, 1.0),
 (3.60, 5.60, 'px/1509518.mp4',  1.0, (.40,.48), (.40,.47), 1.05, 1.20, .62, (1.10,1.0,.90), .35, False, 0.5),
 (5.60, 7.70, 'px/1826716.mp4',  3.0, (.55,.50), (.55,.48), 1.00, 1.08, .70, (1.10,1.0,.90), .45, True, 1.0),
 (7.70, 9.30, 'px/4651625.mp4',  4.0, (.52,.52), (.52,.56), 1.20, 1.45, .62, (1.10,1.0,.90), .45, False, 1.0),
 (9.30, 11.0, 'jump_slow.mp4',   0.0, (.50,.50), (.50,.50), 1.00, 1.00, .62, (1.10,1.0,.90), .40, False, 1.0),
 (11.0, 14.0, 'digA.mp4',        0.2, (.50,.50), (.50,.50), 1.00, 1.00, 1.00, (1,1,1), 1.0, True, 1.0),
 (14.0, 16.0, 'px/6134576.mp4',  4.3, (.50,.55), (.50,.52), 1.00, 1.12, .80, (1.10,1.0,.90), .45, False, 0.7),
 (16.0, 19.6, 'digB.mp4',        0.5, (.50,.50), (.50,.50), 1.00, 1.00, 1.00, (1,1,1), 1.0, False, 1.0),
 (19.6, 20.1, 'BLACK',           0.0, (.5,.5), (.5,.5), 1, 1, 0, (1,1,1), 1, False, 1.0),
 (20.1, 21.9, 'px/3580077.mp4', 15.0, (.56,.33), (.56,.33), 1.00, 1.10, .75, (1.06,1.0,.96), .70, False, 1.0),
 (21.9, 23.6, 'px/12714597.mp4', 3.0, (.42,.45), (.42,.44), 1.00, 1.15, .85, (1.06,1.0,.96), .55, False, 0.6),
 (23.6, 25.5, 'px/7298016.mp4',  2.0, (.51,.38), (.51,.38), 1.00, 1.18, .80, (1.14,1.0,.86), .30, False, 1.0),
 (25.5, 30.0, 'px/12377242.mp4', 4.0, (.50,.42), (.50,.36), 1.05, 1.45, 1.25, (1.06,1.0,.94), .40, True, 1.0),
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
        if t >= 28.95: img = img * max(0.0, 1 - (t-28.95)/0.40)
        o.write((np.clip(img, 0, 1)*255).astype(np.uint8).tobytes())
        if i % 60 == 0: print(f'frame {i}/{N}', file=sys.stderr, flush=True)

main()
