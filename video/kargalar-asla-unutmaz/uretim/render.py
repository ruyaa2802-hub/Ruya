# Renders the 30 s vertical picture (no text, no final grade) to raw frames on stdout.
# Each shot: real footage -> sub-pixel camera move (push-in / drift) -> per-shot exposure & white balance.
import cv2, numpy as np, subprocess, sys

W, H, FPS = 1080, 1920, 30
TOTAL = 30.0
XF = 0.22   # half crossfade at scene boundaries (s)

def ease(k): return k*k*(3-2*k)

# (t0, t1, src, ss, focus_start, focus_end, zoom_start, zoom_end, exposure, wb(b,g,r), sat, xfade_in)
SHOTS = [
 (0.00, 1.90, 'px/5351162.mp4', 10.3, (.58,.47), (.60,.45), 1.00, 1.07, .70, (1.10,1.0,.88), .55, False),
 (1.90, 5.00, 'px/3839326.mp4',  0.0, (.60,.42), (.605,.33), 1.05, 1.55, .78, (1.08,1.0,.90), .50, False),
 (5.00, 7.40, 'px/9902186.mp4',  0.3, (.47,.44), (.46,.40), 1.00, 1.13, .80, (1.06,1.0,.94), .55, True),
 (7.40, 9.00, 'src/c1.webm',    18.0, (.50,.27), (.50,.25), 2.00, 2.30, .62, (1.12,1.0,.88), .45, False),
 (9.00, 11.0, 'px/3795117.mp4',  1.0, (.60,.45), (.61,.44), 1.35, 1.50, 1.05, (1.04,1.0,.96), .50, False),
 (11.0, 14.0, 'px/6351356.mp4',  2.0, (.26,.42), (.32,.40), 1.00, 1.12, .62, (1.10,1.0,.88), .45, True),
 (14.0, 15.8, 'src/c1.webm',    6.35, (.51,.34), (.51,.30), 1.35, 1.55, .60, (1.12,1.0,.88), .45, False),
 (15.8, 18.0, 'px/6351356.mp4', 14.5, (.76,.45), (.72,.44), 1.00, 1.12, .62, (1.10,1.0,.88), .45, False),
 (18.0, 20.2, 'px/7062382.mp4',  0.2, (.30,.50), (.32,.48), 1.00, 1.08, 1.25, (1.05,1.0,.95), .55, True),
 (20.2, 22.2, 'px/6137742.mp4',  7.0, (.60,.42), (.62,.40), 1.00, 1.12, .70, (1.12,1.0,.86), .40, False),
 (22.2, 24.0, 'px/3226454.mp4',  2.0, (.60,.56), (.60,.54), 1.00, 1.10, .85, (1.05,1.0,.95), .55, False),
 (24.0, 30.0, 'S5', 0, None, None, 1, 1, 1.0, (1,1,1), .85, True),
]

class Reader:
    def __init__(self, path, ss, dur):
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
            self.p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', str(ss), '-t', str(dur+1), '-i', path,
                '-vf', f'fps={FPS},scale={self.w}:{self.h}:flags=lanczos', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'],
                stdout=subprocess.PIPE)
        self.last = None
    def next(self):
        b = self.p.stdout.read(self.w*self.h*3)
        if len(b) == self.w*self.h*3:
            self.last = np.frombuffer(b, np.uint8).reshape(self.h, self.w, 3)
        return self.last

def frame_for(shot, rd, t):
    t0, t1, src, ss, f0, f1, z0, z1, ex, wb, sat, _ = shot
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
                    readers[si] = Reader(sh[2], max(0, sh[3] - (XF if sh[11] else 0)), a1 - a0)
                w = 1.0
                if sh[11] and t < t0 + XF: w = (t - a0) / (2*XF)
                layers.append((si, w, frame_for(sh, readers[si], t)))
        # blend (later shot over earlier)
        img = layers[0][2]
        for si, w, f in layers[1:]:
            img = img*(1-w) + f*w
        # opening fade-in (0.25 s) and final blackout handled here: fade 28.75->29.15, black after
        if t < 0.25: img = img * (t/0.25)
        if t >= 28.75: img = img * max(0.0, 1 - (t-28.75)/0.40)
        o.write((np.clip(img, 0, 1)*255).astype(np.uint8).tobytes())
        if i % 60 == 0: print(f'frame {i}/{N}', file=sys.stderr, flush=True)

main()
