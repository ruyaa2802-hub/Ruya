#!/usr/bin/env python3
"""Turuncu kedi – 20 sn dikey (1080x1920) 2.5D animasyon.

Yalnızca ücretsiz/yerel araçlar: numpy + OpenCV (görüntü), numpy (ses), ffmpeg (H.264/AAC).
Kullanım:  python3 render.py [--preview]
"""
import os, sys, subprocess, math
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "kaynak")
OUT_W, OUT_H, FPS, DUR = 1080, 1920, 30, 20.0
NF = int(FPS * DUR)
PREVIEW = "--preview" in sys.argv
rng = np.random.default_rng(7)


def smooth(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


def load(name):
    return cv2.imread(os.path.join(SRC, name), cv2.IMREAD_COLOR).astype(np.float32)


# ---------------------------------------------------------------- warp alanları
class Warp:
    """Gauss ağırlıklı yerel deformasyonlar (kafa eğme, pati, nefes)."""

    def __init__(self, h, w):
        self.h, self.w = h, w
        ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
        self.X, self.Y = xs, ys

    def gauss(self, cx, cy, sx, sy=None):
        sy = sx if sy is None else sy
        return np.exp(-(((self.X - cx) / sx) ** 2 + ((self.Y - cy) / sy) ** 2) / 2).astype(np.float32)

    def segment_weight(self, p0, p1, width):
        (x0, y0), (x1, y1) = p0, p1
        vx, vy = x1 - x0, y1 - y0
        L2 = vx * vx + vy * vy
        t = np.clip(((self.X - x0) * vx + (self.Y - y0) * vy) / L2, 0, 1)
        px, py = x0 + t * vx, y0 + t * vy
        d2 = (self.X - px) ** 2 + (self.Y - py) ** 2
        return (np.exp(-d2 / (2 * width * width)) * smooth(t)).astype(np.float32)


def remap(img, dx, dy, W):
    mx = W.X - dx
    my = W.Y - dy
    return cv2.remap(img, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)


# ---------------------------------------------------------------- göz kırpma
class Eye:
    def __init__(self, img, cx, cy, rx, ry, pad=10):
        self.cx, self.cy, self.rx, self.ry = cx, cy, rx, ry
        x0, y0 = int(cx - rx - pad - 30), int(cy - ry - pad - 30)
        x1, y1 = int(cx + rx + pad + 30), int(cy + ry + pad + 30)
        self.box = (x0, y0, x1, y1)
        crop = img[y0:y1, x0:x1].copy()
        h, w = crop.shape[:2]
        m = np.zeros((h, w), np.uint8)
        cv2.ellipse(m, (int(cx - x0), int(cy - y0)), (int(rx + 19), int(ry + 19)), 0, 0, 360, 255, -1)
        # gözsüz kürk dokusu: inpaint + yukarıdaki kürkten ince detay
        inp = cv2.inpaint(np.clip(crop, 0, 255).astype(np.uint8), m, 15, cv2.INPAINT_TELEA).astype(np.float32)
        inp = cv2.GaussianBlur(inp, (0, 0), 7)
        # detay: gözün hemen üstündeki kürkten yüksek frekans
        sh = int(2 * ry + 14)
        above = img[y0 - sh:y1 - sh, x0:x1]
        hp = above - cv2.GaussianBlur(above, (0, 0), 3)
        self.lid = np.clip(inp * 1.03 + 0.6 * hp, 0, 255)
        ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
        self.u = (xs - (cx - x0)) / (rx + 6)
        self.v = ys
        self.lx = cx - x0
        self.ly = cy - y0
        self.inside = ((((xs - self.lx) / (rx + 13)) ** 2 + ((ys - self.ly) / (ry + 13)) ** 2) <= 1.0).astype(np.float32)

    def apply(self, img, c):
        if c <= 0.01:
            return img
        x0, y0, x1, y1 = self.box
        rx, ry = self.rx + 12, self.ry + 12
        u = np.clip(self.u, -1, 1)
        arc = np.sqrt(np.clip(1 - u * u, 0, 1))
        top = self.ly - ry * arc - 2
        bot = self.ly + ry * arc + 3
        meet = self.ly + 0.30 * self.ry + 0.22 * self.ry * arc
        edge = top + c * (meet - top)
        low = bot + c * (meet - bot)
        d = edge - self.v  # >0: üst kapak altında
        dl = self.v - low  # >0: alt kapak altında
        a = np.clip(np.maximum(d, dl) / 2.5 + 0.5, 0, 1) * self.inside
        a = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 2.0)
        roi = img[y0:y1, x0:x1]
        # kapak gölgelemesi: kenara yaklaştıkça hafif koyulaş
        shade = 1.0 - 0.18 * np.exp(-np.maximum(d, 0) / 10.0)
        lid = self.lid * shade[..., None]
        out = roi * (1 - a[..., None]) + lid * a[..., None]
        # kirpik çizgisi (kapanınca ∪ şeklinde, uyuyan sahneyle uyumlu)
        line = np.exp(-((self.v - edge) ** 2) / (2 * 2.3 ** 2)) * self.inside
        line *= smooth(np.clip((0.92 - np.abs(self.u * (self.rx + 12) / (self.rx + 8))) * 3.5, 0, 1))
        la = 0.85 * line[..., None]
        out = out * (1 - la) + np.array([20, 28, 48], np.float32) * la
        # kapağın altındaki göz küresine gölge
        sh = np.clip(-d, 0, 12) / 12.0
        sh = (1 - sh) * (d < 0) * (dl < 0) * self.inside * 0.35 * c
        out = out * (1 - sh[..., None])
        img = img.copy()
        img[y0:y1, x0:x1] = out
        return img


def blink_curve(t, starts, dur=0.26, hold=0.05):
    c = 0.0
    for s in starts:
        if isinstance(s, tuple):
            s, d, hd = s
        else:
            d, hd = dur, hold
        close = d * 0.35
        if s <= t < s + close:
            c = max(c, smooth((t - s) / close))
        elif s + close <= t < s + close + hd:
            c = 1.0
        elif s + close + hd <= t < s + d + hd:
            c = max(c, 1 - smooth((t - s - close - hd) / (d - close)))
    return c


# ---------------------------------------------------------------- yağmur
class GlassRain:
    def __init__(self, shape, poly, seed, n_slide=26, n_static=140, scale=1.0):
        self.h, self.w = shape
        self.rng = np.random.default_rng(seed)
        m = np.zeros(shape, np.uint8)
        cv2.fillPoly(m, [np.array(poly, np.int32)], 255)
        self.region = m
        xs = [p[0] for p in poly]
        ys = [p[1] for p in poly]
        self.bx0, self.bx1 = max(0, min(xs)), min(self.w, max(xs))
        self.by0, self.by1 = max(0, min(ys)), min(self.h, max(ys))
        r = self.rng
        self.scale = scale
        self.drops = []
        for _ in range(n_slide):
            self.drops.append(self._new_drop(initial=True))
        self.statics = [(r.uniform(self.bx0, self.bx1), r.uniform(self.by0, self.by1),
                         r.uniform(1.2, 3.2) * scale, r.uniform(0, 20)) for _ in range(n_static)]
        self.streaks = [(r.uniform(self.bx0, self.bx1), r.uniform(-200, self.by1), r.uniform(900, 1500),
                         r.uniform(20, 60), r.uniform(0.6, 1.4)) for _ in range(120)]

    def _new_drop(self, initial=False):
        r = self.rng
        x = r.uniform(self.bx0 + 5, self.bx1 - 5)
        y = r.uniform(self.by0, self.by1 * 0.8) if initial else r.uniform(self.by0 - 20, self.by0 + 0.3 * (self.by1 - self.by0))
        return dict(x=x, y=y, y0=y, rad=r.uniform(3.5, 8.5) * self.scale, phase=r.uniform(0, 10),
                    speed=r.uniform(25, 140), wob=r.uniform(0.2, 1.0), born=None)

    def step(self, dt):
        for i, d in enumerate(self.drops):
            # takıl-kay hareketi
            d["phase"] += dt
            burst = 0.5 + 0.5 * math.sin(d["phase"] * 1.7 + d["x"] * 0.01)
            v = d["speed"] * (0.15 + burst ** 3) * (d["rad"] / 6.0)
            d["y"] += v * dt
            d["x"] += math.sin(d["phase"] * 2.3) * d["wob"] * dt * 6
            if d["y"] > self.by1 + 20:
                self.drops[i] = self._new_drop()

    def render(self, frame, t, kitten_free):
        """frame: float32 BGR. kitten_free: 0..1 maske (cam görünen yer)."""
        x0, x1, y0, y1 = int(self.bx0), int(self.bx1), int(self.by0), int(self.by1)
        H = np.zeros((self.h, self.w), np.float32)
        for (sx, sy, sr, ph) in self.statics:
            # yeni damlalar belirir
            if t > ph * 0 or True:
                cv2.circle(H, (int(sx), int(sy)), max(1, int(sr)), 1.0, -1, cv2.LINE_AA)
        for d in self.drops:
            cv2.line(H, (int(d["x"]), int(d["y0"])), (int(d["x"]), int(d["y"])), 0.35, max(1, int(d["rad"] * 0.45)), cv2.LINE_AA)
            cv2.ellipse(H, (int(d["x"]), int(d["y"])), (int(d["rad"]), int(d["rad"] * 1.25)), 0, 0, 360, 1.0, -1, cv2.LINE_AA)
        Hs = cv2.GaussianBlur(H[y0:y1, x0:x1], (0, 0), 2.2)
        gx = cv2.Sobel(Hs, cv2.CV_32F, 1, 0, ksize=3)
        gy = cv2.Sobel(Hs, cv2.CV_32F, 0, 1, ksize=3)
        roi = frame[y0:y1, x0:x1]
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        k = -40.0
        ref = cv2.remap(frame, xx + k * gx, yy + k * gy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        cover = np.clip(Hs * 2.2, 0, 1)
        # damla içi biraz daha parlak/soğuk, kenar koyu, üstte speküler
        spec = cv2.GaussianBlur(np.clip(-gx * 0.6 - gy * 1.0, 0, None), (0, 0), 0.8) ** 1.5 * 220
        rim = np.clip(np.hypot(gx, gy) * 2.5, 0, 1) ** 2
        drop = ref * (0.98 - 0.45 * rim[..., None]) + np.array([255, 245, 235], np.float32) * np.clip(spec, 0, 0.45)[..., None]
        # dışarıda yağan yağmur (camın arkasında, bulanık çizgiler)
        L = np.zeros((y1 - y0, x1 - x0), np.float32)
        for (sx, sy, sp, ln, wd) in self.streaks:
            yy0 = (sy + sp * t) % (y1 - y0 + 300) - 150
            cv2.line(L, (int(sx - x0), int(yy0)), (int(sx - x0 - ln * 0.08), int(yy0 + ln)), 0.5 * wd, 1, cv2.LINE_AA)
        L = cv2.GaussianBlur(L, (0, 0), 1.3)
        m = (self.region[y0:y1, x0:x1].astype(np.float32) / 255.0) * kitten_free[y0:y1, x0:x1]
        out = roi + (L * 70.0)[..., None] * np.array([1.0, 0.97, 0.9], np.float32) * m[..., None]
        a = (cover * m)[..., None]
        out = out * (1 - a) + drop * a
        frame = frame.copy()
        frame[y0:y1, x0:x1] = out
        return frame


def glass_mask(frame):
    b, g, r = frame[..., 0], frame[..., 1], frame[..., 2]
    m = np.clip((b - r - 5) / 25.0, 0, 1)
    return cv2.GaussianBlur(m, (0, 0), 1.5)


# ---------------------------------------------------------------- sahne 1
class Scene1:
    PAD = 360

    def __init__(self):
        img = load("s1.png")
        h, w = img.shape[:2]
        P = self.PAD
        # sade stüdyo arka planını yukarı/aşağı uzat (dikey kadraj için)
        top = cv2.GaussianBlur(img[0:6], (0, 0), 30).mean(axis=0, keepdims=True)
        top = cv2.GaussianBlur(np.repeat(top, 4, 0), (151, 1), 0)[0:1]
        bot = cv2.GaussianBlur(img[h - 6:h], (0, 0), 30).mean(axis=0, keepdims=True)
        bot = cv2.GaussianBlur(np.repeat(bot, 4, 0), (151, 1), 0)[0:1]
        canvas = np.zeros((h + 2 * P, w, 3), np.float32)
        ramp_t = np.linspace(1.04, 1.0, P)[:, None, None]
        ramp_b = np.linspace(1.0, 0.93, P)[:, None, None]
        canvas[:P] = top * ramp_t
        canvas[P + h:] = bot * ramp_b
        canvas[P:P + h] = img
        # dikiş yerlerini yumuşat
        for yb, sgn in ((P, 1), (P + h, -1)):
            band = slice(yb - 40, yb + 40)
            blurred = cv2.GaussianBlur(canvas[band], (0, 0), 12)
            wgt = (1 - np.abs(np.linspace(-1, 1, 80)))[:, None, None]
            canvas[band] = canvas[band] * (1 - wgt) + blurred * wgt
        noise = rng.normal(0, 1.6, canvas.shape).astype(np.float32)
        mask = np.ones(canvas.shape[:2], np.float32)
        mask[P:P + h] = 0
        mask = cv2.GaussianBlur(mask, (0, 0), 10)[..., None]
        canvas = canvas + noise * mask
        self.img = canvas
        self.W = Warp(*canvas.shape[:2])
        W = self.W
        o = P
        self.eyes = [Eye(canvas, 522, 450 + o, 72, 56), Eye(canvas, 786, 388 + o, 69, 58)]
        # kafa eğme: boyun etrafında dönme, kafayla sınırlı
        self.head_w = W.gauss(640, 420 + o, 330, 300)
        self.head_c = (640, 640 + o)
        self.chest_w = W.gauss(640, 860 + o, 230, 200)
        self.ear_w = W.gauss(850, 120 + o, 70, 90)
        self.ear_c = (830, 240 + o)
        self.tail_w = W.gauss(1000, 1110 + o, 90, 70)
        self.tail_c = (900, 1150 + o)

    def frame(self, t):
        img = self.img
        c = blink_curve(t, [1.6, (4.4, 0.55, 0.18)])
        for e in self.eyes:
            img = e.apply(img, c)
        W = self.W
        ang = math.radians(2.2 * math.sin(2 * math.pi * (t - 0.3) / 6.5) + 1.2 * smooth((t - 2.5) / 2.0))
        hx, hy = self.head_c
        dx = ((math.cos(ang) - 1) * (W.X - hx) - math.sin(ang) * (W.Y - hy)) * self.head_w
        dy = (math.sin(ang) * (W.X - hx) + (math.cos(ang) - 1) * (W.Y - hy)) * self.head_w
        br = 0.012 * math.sin(2 * math.pi * t / 2.6)
        dx += br * (W.X - 640) * self.chest_w
        dy += br * (W.Y - 860 - self.PAD) * self.chest_w - 3 * br / 0.012 * self.head_w * 0.4
        # kulak seğirmesi
        ea = math.radians(5.0 * math.exp(-((t - 3.2) / 0.12) ** 2) + 2.5 * math.exp(-((t - 3.45) / 0.1) ** 2))
        ex, ey = self.ear_c
        dx += ((math.cos(ea) - 1) * (W.X - ex) - math.sin(ea) * (W.Y - ey)) * self.ear_w
        dy += (math.sin(ea) * (W.X - ex) + (math.cos(ea) - 1) * (W.Y - ey)) * self.ear_w
        # kuyruk ucu salınımı
        ta = math.radians(4.0 * math.sin(2 * math.pi * t / 2.2))
        tx, ty = self.tail_c
        dx += ((math.cos(ta) - 1) * (W.X - tx) - math.sin(ta) * (W.Y - ty)) * self.tail_w
        dy += (math.sin(ta) * (W.X - tx) + (math.cos(ta) - 1) * (W.Y - ty)) * self.tail_w
        out = remap(img, dx, dy, W)
        # kamera: tam boydan yüze yavaş yaklaşma
        k = smooth(t / 7.0)
        vw = 1110 - 330 * k
        cx = 625 + 20 * k
        cy = (720 - 170 * k) + self.PAD
        return out, (cx, cy, vw)


# ---------------------------------------------------------------- sahne 2
class Scene2:
    GLASS = [(752, 0), (1254, 0), (1254, 1168), (740, 1085), (728, 960), (745, 600)]

    def __init__(self):
        img = load("s2.png")
        self.img = img
        self.W = W = Warp(*img.shape[:2])
        self.eyes = [Eye(img, 573, 383, 56, 48), Eye(img, 746, 317, 41, 45)]
        self.head_w = W.gauss(620, 330, 260, 230)
        self.head_c = (640, 560)
        self.arm_w = np.maximum(W.segment_weight((690, 760), (900, 585), 60), W.gauss(905, 580, 55))
        self.chest_w = W.gauss(560, 780, 200, 220)
        self.rain = GlassRain(img.shape[:2], self.GLASS, seed=3, n_slide=30, n_static=60)

    def frame(self, t, dt):
        img = self.img
        c = blink_curve(t, [2.6, (5.4, 0.4, 0.12)])
        for e in self.eyes:
            img = e.apply(img, c)
        W = self.W
        ang = math.radians(-1.6 * math.sin(2 * math.pi * t / 5.5) - 1.0 * smooth((t - 3.0) / 2.5))
        hx, hy = self.head_c
        dx = ((math.cos(ang) - 1) * (W.X - hx) - math.sin(ang) * (W.Y - hy)) * self.head_w
        dy = (math.sin(ang) * (W.X - hx) + (math.cos(ang) - 1) * (W.Y - hy)) * self.head_w
        # pati: cama iki hafif dokunuş + yavaşça aşağı kayma
        tap = math.exp(-((t - 1.6) / 0.28) ** 2) + math.exp(-((t - 4.3) / 0.3) ** 2)
        slide = 14 * smooth((t - 4.6) / 2.6)
        dx += (-16 * tap) * self.arm_w
        dy += (-10 * tap + slide) * self.arm_w
        br = 0.01 * math.sin(2 * math.pi * t / 2.4)
        dx += br * (W.X - 560) * self.chest_w
        dy += br * (W.Y - 780) * self.chest_w
        out = remap(img, dx, dy, W)
        self.rain.step(dt)
        out = self.rain.render(out, t, glass_mask(out))
        k = smooth(t / 8.0)
        vw = 760 - 90 * k
        cx = 640 + 25 * k
        cy = 560 - 40 * k
        return out, (cx, cy, vw)


# ---------------------------------------------------------------- sahne 3
class Scene3:
    GLASS = [(562, 0), (1254, 0), (1254, 588), (562, 588)]

    def __init__(self):
        img = load("s3.png")
        self.img = img
        self.W = W = Warp(*img.shape[:2])
        self.body_w = W.gauss(470, 760, 300, 220)
        self.head_w = W.gauss(800, 640, 200, 170)
        self.ear_w = W.gauss(960, 360, 55, 70)
        self.ear_c = (930, 470)
        self.lamp_w = W.gauss(170, 300, 260, 260)[..., None]
        self.rain = GlassRain(img.shape[:2], self.GLASS, seed=11, n_slide=22, n_static=50)
        r = np.random.default_rng(5)
        self.motes = [(r.uniform(150, 900), r.uniform(150, 700), r.uniform(1.0, 2.6), r.uniform(0, 6.28)) for _ in range(45)]

    def frame(self, t, dt):
        img = self.img
        W = self.W
        br = 0.014 * (0.5 - 0.5 * math.cos(2 * math.pi * t / 3.4))
        dx = br * (W.X - 470) * self.body_w
        dy = br * (W.Y - 900) * self.body_w
        dy += -4.0 * (br / 0.014) * self.head_w
        ea = math.radians(-6.0 * math.exp(-((t - 3.6) / 0.10) ** 2) - 3.0 * math.exp(-((t - 3.85) / 0.09) ** 2))
        ex, ey = self.ear_c
        dx += ((math.cos(ea) - 1) * (W.X - ex) - math.sin(ea) * (W.Y - ey)) * self.ear_w
        dy += (math.sin(ea) * (W.X - ex) + (math.cos(ea) - 1) * (W.Y - ey)) * self.ear_w
        out = remap(img, dx, dy, W)
        flick = 1 + 0.025 * math.sin(t * 7.1) * math.sin(t * 2.3) + 0.015 * math.sin(t * 13.7)
        out = out * (1 + (flick - 1) * self.lamp_w * 2)
        self.rain.step(dt)
        out = self.rain.render(out, t, glass_mask(out))
        # lamba ışığında süzülen toz zerreleri
        layer = np.zeros(out.shape[:2], np.float32)
        for (mx, my, mr, ph) in self.motes:
            x = mx + 25 * math.sin(t * 0.35 + ph) + 8 * t
            y = my - 6 * t + 12 * math.sin(t * 0.5 + ph * 2)
            cv2.circle(layer, (int(x), int(y)), int(mr + 1), 0.5 + 0.5 * math.sin(t * 1.3 + ph), -1, cv2.LINE_AA)
        layer = cv2.GaussianBlur(layer, (0, 0), 1.6)
        out = out + layer[..., None] * np.array([120, 190, 255], np.float32) * 0.55
        k = smooth(t / 7.0)
        vw = 740 - 120 * k
        cx = 850 - 170 * k
        cy = 600 + 40 * k
        return out, (cx, cy, vw)


# ---------------------------------------------------------------- kompozisyon
def camera(img, cam, t, seed):
    cx, cy, vw = cam
    cx += 2.2 * math.sin(t * 0.9 + seed) + 1.1 * math.sin(t * 2.1 + seed * 2)
    cy += 1.8 * math.sin(t * 0.7 + seed * 3) + 0.9 * math.sin(t * 1.9 + seed)
    s = OUT_W / vw
    vh = OUT_H / s
    h, w = img.shape[:2]
    cx = min(max(cx, vw / 2), w - vw / 2)
    cy = min(max(cy, vh / 2), h - vh / 2)
    M = np.array([[s, 0, -s * (cx - vw / 2)], [0, s, -s * (cy - vh / 2)]], np.float32)
    return cv2.warpAffine(img, M, (OUT_W, OUT_H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)


yy, xx = np.mgrid[0:OUT_H, 0:OUT_W].astype(np.float32)
VIG = (1 - 0.32 * smooth((np.hypot((xx - OUT_W / 2) / (OUT_W * 0.75), (yy - OUT_H / 2) / (OUT_H * 0.62)) - 0.45) / 0.7))[..., None]
GRAIN = [rng.normal(0, 2.2, (OUT_H // 2, OUT_W // 2)).astype(np.float32) for _ in range(6)]


def grade(img, t, warmth):
    img = img * VIG
    img[..., 2] *= 1 + 0.03 * warmth
    img[..., 0] *= 1 - 0.03 * warmth
    g = cv2.resize(GRAIN[int(t * FPS) % len(GRAIN)], (OUT_W, OUT_H), interpolation=cv2.INTER_LINEAR)
    return img + g[..., None]


# zaman çizelgesi
S1 = (0.0, 7.0)
S2 = (6.0, 14.0)
S3 = (13.0, 20.0)


def main():
    out_dir = os.path.join(HERE, "cikti")
    os.makedirs(out_dir, exist_ok=True)
    s1, s2, s3 = Scene1(), Scene2(), Scene3()
    dt = 1.0 / FPS
    frames = range(0, NF, 15) if PREVIEW else range(NF)
    if PREVIEW:
        pdir = os.path.join(out_dir, "onizleme")
        os.makedirs(pdir, exist_ok=True)
    else:
        silent = os.path.join(out_dir, "_video_sessiz.mp4")
        ff = subprocess.Popen([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24",
            "-s", f"{OUT_W}x{OUT_H}", "-r", str(FPS), "-i", "-",
            "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-profile:v", "high", "-level", "4.2",
            "-pix_fmt", "yuv420p", silent], stdin=subprocess.PIPE)
    for i in frames:
        t = i / FPS
        layers = []
        if S1[0] <= t < S1[1]:
            im, cam = s1.frame(t - S1[0])
            layers.append((camera(im, cam, t, 1.0), 0.0))
        if S2[0] <= t < S2[1]:
            im, cam = s2.frame(t - S2[0], dt)
            layers.append((camera(im, cam, t, 2.0), 0.4))
        if S3[0] <= t <= S3[1]:
            im, cam = s3.frame(t - S3[0], dt)
            layers.append((camera(im, cam, t, 3.0), 1.0))
        if len(layers) == 1:
            img, warm = layers[0]
        else:
            # yumuşak, rüya gibi geçiş: çapraz geçiş + ortada hafif bulanıklık
            a_start = S2[0] if t < S2[1] - 1.0 and t < 7.5 else S3[0]
            a = smooth((t - a_start) / 1.0)
            blur = 6.0 * math.sin(math.pi * a)
            (A, wa), (B, wb) = layers
            if blur > 0.3:
                A = cv2.GaussianBlur(A, (0, 0), blur)
                B = cv2.GaussianBlur(B, (0, 0), blur)
            img = A * (1 - a) + B * a
            warm = wa * (1 - a) + wb * a
        img = grade(img, t, warm)
        fade = smooth(t / 0.6) * (1 - smooth((t - (DUR - 1.8)) / 1.8))
        img = img * fade
        img8 = np.clip(img, 0, 255).astype(np.uint8)
        if PREVIEW:
            cv2.imwrite(os.path.join(pdir, f"f{i:03d}.jpg"), cv2.resize(img8, (540, 960)), [cv2.IMWRITE_JPEG_QUALITY, 88])
        else:
            ff.stdin.write(img8.tobytes())
        if i % 60 == 0:
            print(f"kare {i}/{NF}", flush=True)
    if not PREVIEW:
        ff.stdin.close()
        ff.wait()
        print("video bitti:", silent)


if __name__ == "__main__":
    main()
