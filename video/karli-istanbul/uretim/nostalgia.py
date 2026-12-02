# Nostalgic stills film: each image gets a slow Ken Burns move (cover-pan for photos, fit-on-blurred-
# backdrop for paintings), a real snowfall layer (screen blend), a warm faded grade, and an on-frame
# year caption + photo credit. Shots crossfade. Writes raw 1080x1920 BGR frames to stdout.
import cv2, numpy as np, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

W, H, FPS, TOTAL = 1080, 1920, 30, 30.0
XF = 0.35
K = '/tmp/claude-0/-home-user-Ruya/2503d595-3744-525b-9e58-48e96c44d3b3/scratchpad/w/kar/'
CINZEL = K + 'fonts/package/600SemiBold/Cinzel_600SemiBold.ttf'
INTER = K + 'fonts/package/400Regular/Inter_400Regular.ttf'

# (t0, t1, image, mode, crop(x0,y0,x1,y1) or None, pan_from(cx,cy,zoom), pan_to(cx,cy,zoom), caption, credit)
SHOTS = [
 (0.0, 3.5,  'eski/img/e03.jpg', 'cover', None, (.50,.55,1.00), (.50,.45,1.12), '', 'Foto: Maurice Flesier · CC BY-SA 4.0'),
 (3.5, 7.9,  'eski/img/e05.jpg', 'fit',   None, (.50,.50,1.00), (.50,.50,1.08), '1874 · AYVAZOVSKİ', 'Ivan Ayvazovski, "Karlar Altında Donmuş Boğaz" · Kamu malı'),
 (7.9, 12.4, 'eski/img/e08.jpg', 'fit',   (.125,.27,.735,.71), (.50,.50,1.00), (.50,.50,1.08), '1922 · SAMİ YETİK', 'Sami Yetik, "İstanbul\'dan Karlı Manzara" · Foto: LuaLua32 · CC BY-SA 4.0'),
 (12.4, 13.6,'eski/img/e04.jpg', 'cover', None, (.45,.50,1.00), (.50,.48,1.06), '2004 · AYASOFYA', 'Foto: Gunnar Bach Pedersen · Kamu malı'),
 (13.6, 14.75,'eski/img/e01.jpg','cover', None, (.40,.50,1.00), (.46,.48,1.06), '2015 · SULTANAHMET', 'Foto: Maurice Flesier · CC BY-SA 4.0'),
 (14.75,15.8,'eski/img/e07.jpg', 'cover', None, (.40,.55,1.00), (.44,.52,1.06), '2010 · YENİ CAMİ', 'Foto: EmrErd · CC BY-SA 4.0'),
 (15.8, 16.7,'eski/img/e02.jpg', 'cover', None, (.50,.45,1.05), (.52,.42,1.12), '2022 · GALATA', 'Foto: Melih1969 · CC BY-SA 4.0'),
 (16.7, 17.9,'eski/img/e00.jpg', 'cover', None, (.30,.55,1.00), (.40,.52,1.05), '2016', 'Foto: Pedro J Pacheco · CC BY-SA 4.0'),
 (17.9, 19.4,'eski/img/e11.jpg', 'cover', None, (.55,.55,1.00), (.50,.52,1.08), '2017', 'Foto: Güldem Üstün · CC BY 2.0'),
 (19.4, 21.3,'photos/p01.jpg',   'cover', None, (.50,.55,1.00), (.50,.48,1.10), '19 ŞUBAT 2025', 'Foto: Kadı · CC BY 4.0'),
 (21.3, 23.4,'photos/p03.jpg',   'cover', None, (.50,.60,1.00), (.50,.52,1.08), '21 ŞUBAT 2025', 'Foto: Kadı · CC BY 4.0'),
 (23.4, 25.9,'eski/img/e06.jpg', 'cover', None, (.40,.50,1.00), (.48,.48,1.08), '', 'Foto: aydın koç · CC BY-SA 3.0'),
 (25.9, 30.0,'photos/p02.jpg',   'cover', None, (.50,.62,1.00), (.50,.50,1.18), '', 'Foto: Kadı · CC BY 4.0'),
]

def load(path, crop):
    im = cv2.imread(K + path)
    if im is None: raise SystemExit('missing ' + path)
    if crop:
        h, w = im.shape[:2]; x0, y0, x1, y1 = crop
        im = im[int(y0*h):int(y1*h), int(x0*w):int(x1*w)]
    return im.astype(np.float32)/255

def overlay_text(caption, credit):
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    if caption:
        f = ImageFont.truetype(CINZEL, 60); tw = d.textlength(caption, font=f)
        for dx, dy, c in [(3, 3, (0, 0, 0, 170)), (0, 0, (246, 240, 228, 255))]:
            d.text(((W-tw)/2+dx, 230+dy), caption, font=f, fill=c, anchor='ls')
    if credit:
        size = 24; f2 = ImageFont.truetype(INTER, size)
        while d.textlength(credit, font=f2) > W-80: size -= 1; f2 = ImageFont.truetype(INTER, size)
        tw = d.textlength(credit, font=f2)
        d.text(((W-tw)/2+2, H-120+2), credit, font=f2, fill=(0, 0, 0, 160), anchor='ls')
        d.text(((W-tw)/2, H-120), credit, font=f2, fill=(232, 228, 220, 210), anchor='ls')
    a = np.asarray(lay).astype(np.float32)/255
    return a[..., [2, 1, 0]], a[..., 3:4]

def ease(k): return k*k*(3-2*k)

def render_shot(sh, t):
    t0, t1, path, mode, crop, p0, p1, cap, cred = sh
    img = CACHE[path]
    k = ease(np.clip((t-t0)/(t1-t0), 0, 1))
    cx = p0[0]+(p1[0]-p0[0])*k; cy = p0[1]+(p1[1]-p0[1])*k; z = p0[2]+(p1[2]-p0[2])*k
    h, w = img.shape[:2]
    def cover(src, cx, cy, z):
        hh, ww = src.shape[:2]; s = max(W/ww, H/hh)*z
        cw, ch = W/s, H/s
        x = np.clip(cx*ww, cw/2, ww-cw/2); y = np.clip(cy*hh, ch/2, hh-ch/2)
        M = np.float32([[s, 0, W/2-s*x], [0, s, H/2-s*y]])
        return cv2.warpAffine(src, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    if mode == 'cover':
        out = cover(img, cx, cy, z)
    else:   # fit: painting full-width over its own blurred, darkened enlargement
        bg = cv2.GaussianBlur(cover(img, .5, .5, 1.0), (0, 0), 40)*0.45
        s = min(W*0.94/w, 1040/h)*z; nw, nh = int(w*s), int(h*s)
        fg = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_CUBIC)
        out = bg.copy(); x0 = (W-nw)//2; y0 = int(H*0.465 - nh/2)
        xa, ya = max(0, x0), max(0, y0); xb, yb = min(W, x0+nw), min(H, y0+nh)
        out[ya:yb, xa:xb] = fg[ya-y0:yb-y0, xa-x0:xb-x0]
        sh_ = np.zeros((H, W), np.float32); sh_[ya:yb, xa:xb] = 1
        out *= (1 - 0.0*sh_)[..., None]
    return out

def grade(f):
    # warm, faded, slightly desaturated "memory" look
    g = f.mean(axis=2, keepdims=True); f = g + (f-g)*0.72
    f = f*np.array([0.90, 0.98, 1.06], np.float32)          # BGR warm
    f = 0.05 + f*0.90                                          # lifted blacks, softened whites
    return np.clip(f, 0, 1)

CACHE = {}
for sh in SHOTS: CACHE.setdefault(sh[2], load(sh[2], sh[4]))
TEXT = [overlay_text(sh[7], sh[8]) for sh in SHOTS]
snow = subprocess.Popen(['ffmpeg', '-v', 'error', '-stream_loop', '3', '-ss', '5', '-i', K+'px/6804544.mp4',
                         '-vf', f'fps={FPS},scale=-2:{H},crop={W}:{H},eq=contrast=1.4:brightness=-0.03',
                         '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
o = sys.stdout.buffer
N = int(TOTAL*FPS)
for i in range(N):
    t = i/FPS
    acc = None; wsum = 0
    for j, sh in enumerate(SHOTS):
        a0 = sh[0] - (XF if j else 0); a1 = sh[1] + (XF if j < len(SHOTS)-1 else 0)
        if not (a0 <= t < a1): continue
        w = 1.0
        if j and t < sh[0]+XF: w = (t-a0)/(2*XF)
        if j < len(SHOTS)-1 and t > sh[1]-XF: w = min(w, (a1-t)/(2*XF))
        f = grade(render_shot(sh, t))
        tc, ta = TEXT[j]; f = f*(1-ta*w) + tc*ta*w if False else f*(1-ta) + tc*ta
        acc = f*w if acc is None else acc + f*w; wsum += w
    img = acc/max(wsum, 1e-6)
    b = snow.stdout.read(W*H*3)
    if len(b) == W*H*3:
        s = np.frombuffer(b, np.uint8).reshape(H, W, 3).astype(np.float32)/255*0.75
        img = 1-(1-img)*(1-s)                                  # screen blend: real snowfall layer
    if t < 0.3: img *= t/0.3
    if t >= 28.85: img *= max(0.0, 1-(t-28.85)/0.40)
    o.write((np.clip(img, 0, 1)*255).astype(np.uint8).tobytes())
    if i % 90 == 0: print(f'frame {i}/{N}', file=sys.stderr, flush=True)
