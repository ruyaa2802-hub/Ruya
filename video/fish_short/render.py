#!/usr/bin/env python3
"""Crying Fish — a 25 s vertical (9:16) pastel cartoon short.

Scenes
  1. (0.0–7.5s)  Fish on a pink sofa reads its phone, lips tremble, bursts into
                 a fountain of tears that floods the room like a pool.
  2. (7.5–13.5s) Pastel cosmos: the 12 zodiac signs float in a line and hand the
                 fish a giant overflowing basket of glowing hearts. It struggles.
  3. (13.5–19.5s) Rainy city bus, music-video drama: fish stares out the window,
                 wind blowing its fins.
  4. (19.5–25.0s) Ending: the bus stops, rain clears into a rainbow, the fish hops
                 out hugging the heart basket, hearts burst, it winks. Iris out.

Usage:  python3 render.py [out.mp4]          full render (needs ffmpeg)
        python3 render.py --still 4.0 x.png  render a single frame
"""
import math
import os
import random
import subprocess
import sys
import wave
from functools import lru_cache
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920            # output size
K = 4 / 3                    # supersampling factor (virtual coords -> canvas px)
CW, CH = int(W * K), int(H * K)
FPS = 30
DUR = 25.0
S1, S2, S3, S4 = 0.0, 7.5, 13.5, 19.5
FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

# ---------------------------------------------------------------- palette
FISH_BODY = (255, 186, 150)
FISH_BELLY = (255, 222, 196)
FISH_FIN = (255, 140, 190)
FISH_FIN_LT = (255, 190, 225)
FISH_LINE = (150, 70, 110)
IRIS = (60, 40, 110)
IRIS_LT = (130, 100, 220)
TEAR = (120, 205, 255)
HEART_COLS = [(255, 110, 160), (255, 150, 190), (255, 90, 130), (220, 140, 255), (255, 175, 120)]
PASTELS = [(255, 170, 200), (180, 210, 255), (200, 180, 255), (255, 215, 160),
           (170, 235, 210), (255, 190, 235)]


# ---------------------------------------------------------------- helpers
def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def ease(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def ease_out(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def back(x):
    x = clamp(x)
    c1 = 1.9
    return 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2


def lerp(a, b, t):
    return a + (b - a) * t


def lerpc(c1, c2, t):
    return tuple(int(lerp(a, b, t)) for a, b in zip(c1, c2))


def rgba(c, a):
    return (c[0], c[1], c[2], int(clamp(a, 0, 255)))


def hrand(*k):
    """Deterministic pseudo random in [0,1) from integer keys."""
    return random.Random(hash(k) & 0xFFFFFFFF).random()


@lru_cache(maxsize=64)
def font(size, bold=True):
    return ImageFont.truetype(FONT_BOLD if bold else FONT_REG, int(size * K))


HEART_UNIT = []
for i in range(48):
    a = i / 48 * 2 * math.pi
    HEART_UNIT.append((16 * math.sin(a) ** 3 / 17,
                       -(13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) / 17))


class Pen:
    """Drawing in virtual 1080x1920 coords onto a supersampled image."""

    def __init__(self, img, ox=0.0, oy=0.0):
        self.img = img
        self.d = ImageDraw.Draw(img, "RGBA")
        self.ox, self.oy = ox, oy

    def p(self, x, y):
        return ((x + self.ox) * K, (y + self.oy) * K)

    def ell(self, cx, cy, rx, ry, fill=None, outline=None, width=0):
        x0, y0 = self.p(cx - rx, cy - ry)
        x1, y1 = self.p(cx + rx, cy + ry)
        if x1 <= x0 or y1 <= y0:
            return
        self.d.ellipse([x0, y0, x1, y1], fill=fill, outline=outline, width=max(0, int(width * K)))

    def circ(self, cx, cy, r, fill=None, outline=None, width=0):
        self.ell(cx, cy, r, r, fill, outline, width)

    def poly(self, pts, fill=None, outline=None, width=0):
        self.d.polygon([self.p(x, y) for x, y in pts], fill=fill, outline=outline,
                       width=max(1, int(width * K)) if outline else 0)

    def line(self, pts, fill, width, round_caps=True):
        pp = [self.p(x, y) for x, y in pts]
        self.d.line(pp, fill=fill, width=max(1, int(width * K)), joint="curve")
        if round_caps:
            r = width / 2
            for x, y in (pts[0], pts[-1]):
                self.circ(x, y, r, fill=fill)

    def rrect(self, x0, y0, x1, y1, rad, fill=None, outline=None, width=0):
        a = self.p(x0, y0)
        b = self.p(x1, y1)
        self.d.rounded_rectangle([a[0], a[1], b[0], b[1]], radius=rad * K, fill=fill,
                                 outline=outline, width=max(0, int(width * K)))

    def arc(self, cx, cy, rx, ry, start, end, fill, width):
        x0, y0 = self.p(cx - rx, cy - ry)
        x1, y1 = self.p(cx + rx, cy + ry)
        self.d.arc([x0, y0, x1, y1], start, end, fill=fill, width=max(1, int(width * K)))

    def text(self, x, y, s, size, fill, stroke=0, stroke_fill=None, bold=True, anchor="mm"):
        self.d.text(self.p(x, y), s, font=font(size, bold), fill=fill, anchor=anchor,
                    stroke_width=int(stroke * K), stroke_fill=stroke_fill)

    def heart(self, cx, cy, s, fill, rot=0.0, outline=None, width=0):
        c, sn = math.cos(rot), math.sin(rot)
        pts = [(cx + s * (x * c - y * sn), cy + s * (x * sn + y * c)) for x, y in HEART_UNIT]
        self.poly(pts, fill=fill, outline=outline, width=width)

    def star(self, cx, cy, r, fill):
        pts = []
        for i in range(8):
            a = i * math.pi / 4 - math.pi / 2
            rr = r if i % 2 == 0 else r * 0.28
            pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
        self.poly(pts, fill=fill)


def rot_ellipse(cx, cy, rx, ry, ang, n=28):
    c, s = math.cos(ang), math.sin(ang)
    out = []
    for i in range(n):
        a = i / n * 2 * math.pi
        x, y = rx * math.cos(a), ry * math.sin(a)
        out.append((cx + x * c - y * s, cy + x * s + y * c))
    return out


def blur_rgba(layer, radius):
    return layer.convert("RGBa").filter(ImageFilter.GaussianBlur(radius)).convert("RGBA")


def glow_paste(base, layer, radius=30, strength=1, sharp=True, at=(0, 0)):
    """Paste a soft glow of `layer` (plus the layer itself) onto `base`."""
    sm = layer.resize((max(1, layer.width // 4), max(1, layer.height // 4)), Image.BILINEAR)
    g = blur_rgba(sm, radius * K / 4).resize(layer.size, Image.BILINEAR)
    for _ in range(strength):
        base.paste(g, at, g)
    if sharp:
        base.paste(layer, at, layer)


def vgrad(stops, w=CW, h=CH):
    ys = np.linspace(0, 1, h)
    arr = np.zeros((h, 3))
    pos = [s[0] for s in stops]
    for ch in range(3):
        arr[:, ch] = np.interp(ys, pos, [s[1][ch] for s in stops])
    img = np.repeat(arr[:, None, :], w, axis=1).astype(np.uint8)
    return Image.fromarray(img, "RGB")


@lru_cache(maxsize=1)
def vignette():
    yy, xx = np.mgrid[0:CH // 4, 0:CW // 4]
    cx, cy = CW / 8, CH / 8
    d = np.sqrt(((xx - cx) / cx) ** 2 + ((yy - cy) / cy) ** 2)
    a = np.clip((d - 0.75) / 0.6, 0, 1) ** 2 * 110
    v = np.zeros((CH // 4, CW // 4, 4), np.uint8)
    v[..., 0], v[..., 1], v[..., 2] = 140, 60, 140
    v[..., 3] = a.astype(np.uint8)
    return Image.fromarray(v, "RGBA").resize((CW, CH), Image.BILINEAR)


# ---------------------------------------------------------------- the fish
def fish_layer(r, face=0.0, look=(0.0, 0.0), eyes="open", mouth="smile", tremble=0.0,
               t=0.0, tail_amp=0.25, tail_speed=4.0, wind=0.0, gloss=0.0, lid=0.0,
               brows=None, blush=1.0, sweat=0.0, fin_raise=0.0):
    """Return an RGBA layer with the fish centred. face in [-1,1] turns the head."""
    L = 3.6 * r
    img = Image.new("RGBA", (int(L * K), int(L * K)), (0, 0, 0, 0))
    P = Pen(img, L / 2, L / 2)
    side = -1 if face > 0 else 1              # tail on the opposite side of the gaze
    if face == 0:
        side = 1
    fx = face * 0.2 * r                       # face feature shift

    # --- tail (behind body)
    wag = math.sin(t * tail_speed) * tail_amp * r + wind * r * 0.25 * (1 + 0.4 * math.sin(t * 19))
    bx = side * 0.8 * r
    tip = side * (1.62 + 0.1 * abs(wind)) * r
    pts = [(bx, -0.18 * r)]
    for i in range(13):
        u = i / 12
        ang = lerp(-1.0, 1.0, u)
        rad = 0.62 * r * (1 - 0.28 * math.cos(u * math.pi * 2) ** 2)
        pts.append((tip + side * 0.12 * r * math.cos(ang * 1.4), wag * (0.6 + 0.4 * u) + rad * ang))
    pts.append((bx, 0.18 * r))
    P.poly(pts, fill=FISH_FIN, outline=FISH_LINE, width=0.035 * r)
    for k in (-0.35, 0.0, 0.35):
        P.line([(bx + side * 0.15 * r, 0), (tip - side * 0.05 * r, wag * 0.8 + k * r)],
               fill=rgba(FISH_FIN_LT, 230), width=0.05 * r)

    # --- dorsal fin
    sway = math.sin(t * tail_speed * 0.9 + 1) * 0.08 * r + wind * 0.5 * r * (1 + 0.3 * math.sin(t * 21))
    dorsal = [(-0.45 * r, -0.78 * r), (-0.2 * r + sway * 0.6, -1.2 * r), (0.15 * r + sway, -1.38 * r),
              (0.35 * r + sway * 0.8, -1.18 * r), (0.5 * r, -0.75 * r)]
    P.poly(dorsal, fill=FISH_FIN, outline=FISH_LINE, width=0.035 * r)
    P.line([(0.0, -0.85 * r), (0.15 * r + sway * 0.9, -1.25 * r)], fill=rgba(FISH_FIN_LT, 230), width=0.05 * r)

    # --- body
    P.ell(0, 0, 1.05 * r, r, fill=FISH_BODY, outline=FISH_LINE, width=0.04 * r)
    P.ell(fx * 0.5, 0.42 * r, 0.72 * r, 0.48 * r, fill=rgba(FISH_BELLY, 235))
    P.ell(-0.42 * r, -0.55 * r, 0.32 * r, 0.18 * r, fill=(255, 255, 255, 95))
    P.circ(-0.62 * r, -0.36 * r, 0.06 * r, fill=(255, 255, 255, 120))
    # scale spots
    for sx, sy in ((0.6, -0.5), (0.75, -0.25), (-0.75, 0.1), (0.5, -0.7)):
        P.arc(sx * r, sy * r, 0.1 * r, 0.08 * r, 200, 340, fill=rgba(FISH_LINE, 70), width=0.025 * r)

    # --- side fins
    flap = math.sin(t * 7) * 0.25 + wind * 0.6 * math.sin(t * 23) - fin_raise
    for s in (-1, 1):
        ang = s * (0.55 + flap) + (wind * 0.5)
        P.poly(rot_ellipse(s * 0.98 * r, 0.32 * r, 0.3 * r, 0.15 * r, ang),
               fill=FISH_FIN, outline=FISH_LINE, width=0.03 * r)

    # --- cheeks
    for s in (-1, 1):
        P.ell(fx + s * 0.6 * r, 0.25 * r, 0.17 * r, 0.1 * r, fill=(255, 120, 150, int(140 * blush)))

    # --- eyes
    er = 0.36 * r
    jitter = tremble * 0.012 * r * math.sin(t * 60)
    for s in (-1, 1):
        ex, ey = fx + s * 0.42 * r * (1 - 0.15 * abs(face) * (s == side)), -0.15 * r
        ex += jitter
        mode = eyes
        if eyes == "wink":
            mode = "happy" if s == -1 else "open"
        if mode in ("open", "strain"):
            P.ell(ex, ey, er, er * 1.08, fill=(255, 255, 255), outline=FISH_LINE, width=0.035 * r)
            ir = er * (0.72 if mode == "open" else 0.45)
            ix, iy = ex + look[0] * er * 0.22, ey + look[1] * er * 0.2
            P.ell(ix, iy, ir, ir * 1.05, fill=IRIS)
            P.ell(ix, iy + ir * 0.3, ir * 0.7, ir * 0.55, fill=rgba(IRIS_LT, 200))
            P.circ(ix, iy, ir * 0.35, fill=(25, 15, 50))
            P.circ(ix - ir * 0.38, iy - ir * 0.4, ir * 0.3, fill=(255, 255, 255))
            P.circ(ix + ir * 0.35, iy + ir * 0.38, ir * 0.14, fill=(255, 255, 255))
            P.star(ix + ir * 0.45, iy - ir * 0.5, ir * 0.22 * (0.8 + 0.3 * math.sin(t * 6 + s)),
                   fill=(255, 255, 255, 230))
            if gloss > 0:   # welling tears
                P.ell(ex, ey + er * 0.55, er * 0.85, er * 0.45 * gloss, fill=rgba(TEAR, 170))
                P.circ(ex - er * 0.3, ey + er * 0.55, er * 0.12 * gloss, fill=(255, 255, 255, 220))
            if lid > 0:     # heavy dramatic eyelid
                ly = ey - er * 1.1 + lid * er * 1.1
                P.d.chord([*P.p(ex - er * 1.04, ey - er * 1.13), *P.p(ex + er * 1.04, ey + er * 1.13)],
                          180, 360, fill=FISH_BODY)
                P.poly([(ex - er * 1.05, ey - er * 0.01), (ex + er * 1.05, ey - er * 0.01),
                        (ex + er * 1.05, ly), (ex - er * 1.05, ly)], fill=FISH_BODY)
                P.line([(ex - er, ly), (ex + er, ly)], fill=FISH_LINE, width=0.04 * r)
                for k in range(3):
                    lx = ex + (k - 1) * er * 0.5 + s * er * 0.3
                    P.line([(lx, ly), (lx + s * er * 0.15, ly - er * 0.25)], fill=FISH_LINE, width=0.03 * r)
        elif mode == "cry":     # squeezed > <
            w_ = er * 0.8
            P.line([(ex - s * w_, ey - w_ * 0.6), (ex + s * w_ * 0.4, ey), (ex - s * w_, ey + w_ * 0.6)],
                   fill=FISH_LINE, width=0.07 * r)
        elif mode == "happy":   # ^ ^
            P.arc(ex, ey + er * 0.25, er * 0.75, er * 0.7, 200, 340, fill=FISH_LINE, width=0.07 * r)
        if brows == "sad":
            P.line([(ex - s * er * 0.1, ey - er * 1.35), (ex + s * er * 0.7, ey - er * 1.1)],
                   fill=FISH_LINE, width=0.05 * r)
        elif brows == "strain":
            P.line([(ex + s * er * 0.9, ey - er * 1.45), (ex - s * er * 0.2, ey - er * 1.15)],
                   fill=FISH_LINE, width=0.06 * r)

    # --- mouth
    mx, my = fx, 0.38 * r
    if mouth == "smile":
        P.arc(mx, my - 0.06 * r, 0.16 * r, 0.12 * r, 20, 160, fill=FISH_LINE, width=0.05 * r)
    elif mouth == "big_smile":
        P.d.chord([*P.p(mx - 0.2 * r, my - 0.2 * r), *P.p(mx + 0.2 * r, my + 0.18 * r)], 0, 180,
                  fill=(170, 40, 80), outline=FISH_LINE, width=int(0.04 * r * K))
        P.ell(mx, my + 0.1 * r, 0.1 * r, 0.05 * r, fill=(255, 130, 160))
    elif mouth == "o":
        P.ell(mx, my, 0.07 * r, 0.09 * r, fill=(170, 40, 80), outline=FISH_LINE, width=0.03 * r)
    elif mouth == "pout":
        P.line([(mx - 0.09 * r, my), (mx + 0.09 * r, my - 0.01 * r)], fill=FISH_LINE, width=0.045 * r)
    elif mouth == "tremble":
        pts = []
        for i in range(17):
            u = i / 16
            x = lerp(-0.18, 0.18, u) * r
            y = 0.05 * r * (2 * abs(u - 0.5)) ** 1.5 * -1 + 0.04 * r
            y += math.sin(u * 14 + t * 55) * tremble * 0.035 * r
            pts.append((mx + x, my + y))
        pts = [(x, y + 0.03 * r * (1 - (2 * abs(i / 16 - 0.5)) ** 2) * -1) for i, (x, y) in enumerate(pts)]
        P.line(pts, fill=(200, 80, 120), width=0.07 * r)
        P.line(pts, fill=FISH_LINE, width=0.035 * r)
    elif mouth == "wail":
        open_ = 0.2 + 0.07 * math.sin(t * 30)
        P.ell(mx, my + 0.05 * r, 0.24 * r, open_ * r, fill=(150, 30, 70), outline=FISH_LINE, width=0.04 * r)
        P.ell(mx, my + 0.05 * r + open_ * r * 0.55, 0.14 * r, open_ * r * 0.4, fill=(255, 120, 150))
        P.ell(mx, my + 0.05 * r - open_ * r * 0.55, 0.04 * r, 0.05 * r, fill=(255, 150, 170))
    elif mouth == "strain":
        P.rrect(mx - 0.2 * r, my - 0.06 * r, mx + 0.2 * r, my + 0.08 * r, 0.05 * r, fill=(255, 255, 255),
                outline=FISH_LINE, width=0.035 * r)
        P.line([(mx - 0.19 * r, my + 0.01 * r), (mx + 0.19 * r, my + 0.01 * r)], fill=FISH_LINE,
               width=0.02 * r, round_caps=False)
        for k in (-0.1, 0, 0.1):
            P.line([(mx + k * r, my - 0.05 * r), (mx + k * r, my + 0.07 * r)], fill=FISH_LINE,
                   width=0.015 * r, round_caps=False)

    # --- sweat drops
    if sweat > 0:
        for i, (sx, sy) in enumerate(((0.9, -0.75), (-0.95, -0.6), (1.05, -0.2))):
            ph = (t * 1.6 + i * 0.37) % 1.0
            dx, dy = sx * r + math.copysign(ph * 0.2 * r, sx), sy * r + ph * 0.35 * r
            a = sweat * (1 - ph) * 255
            P.poly([(dx, dy - 0.13 * r), (dx - 0.06 * r, dy), (dx + 0.06 * r, dy)], fill=rgba(TEAR, a))
            P.circ(dx, dy + 0.01 * r, 0.065 * r, fill=rgba(TEAR, a))
    return img


def paste_fish(base, cx, cy, r, rot=0.0, sx=1.0, sy=1.0, **kw):
    lay = fish_layer(r, **kw)
    if sx != 1.0 or sy != 1.0:
        lay = lay.resize((max(1, int(lay.width * sx)), max(1, int(lay.height * sy))), Image.BICUBIC)
    if rot:
        lay = lay.rotate(rot, resample=Image.BICUBIC)
    # anchor: body centre; when squashing vertically keep the bottom on the ground
    oy = (1 - sy) * r * K
    base.paste(lay, (int(cx * K - lay.width / 2), int(cy * K - lay.height / 2 + oy)), lay)


# ---------------------------------------------------------------- props
def draw_phone(P, x, y, t, rot=0.0):
    w, h = 62, 105
    P.rrect(x - w, y - h, x + w, y + h, 22, fill=(90, 60, 140), outline=(60, 40, 100), width=5)
    pulse = 0.5 + 0.5 * math.sin(t * 6)
    P.rrect(x - w + 10, y - h + 16, x + w - 10, y + h - 16, 12, fill=lerpc((170, 230, 255), (215, 245, 255), pulse))
    # broken heart on screen
    P.heart(x, y - 10, 34, fill=(255, 110, 150))
    P.line([(x, y - 30), (x - 8, y - 12), (x + 7, y), (x - 3, y + 22)], fill=(215, 245, 255), width=6)
    P.text(x, y + 62, "seen", 20, fill=(120, 110, 160), bold=True)


def draw_sofa(P):
    P.rrect(150, 820, 930, 1180, 90, fill=(255, 150, 195), outline=(220, 100, 160), width=6)
    for x in (410, 670):
        P.line([(x, 860), (x, 1150)], fill=(235, 125, 175), width=6)
    for x in (280, 540, 800):
        P.circ(x, 980, 9, fill=(225, 110, 165))
    P.rrect(120, 1110, 960, 1330, 70, fill=(255, 172, 210), outline=(220, 100, 160), width=6)
    P.rrect(150, 1125, 930, 1165, 20, fill=(255, 200, 225, 160))
    for x in (90, 830):
        P.rrect(x, 960, x + 160, 1340, 75, fill=(245, 135, 185), outline=(215, 95, 155), width=6)
        P.ell(x + 80, 990, 60, 22, fill=(255, 180, 215, 170))
    for x in (190, 860):
        P.rrect(x, 1330, x + 40, 1400, 12, fill=(200, 120, 160))


def draw_basket(scale, t, hearts=1.0, tilt=0.0, spill=0.0):
    """Return RGBA layer (600x600 virtual * scale) with a glowing heart basket."""
    S = 640
    img = Image.new("RGBA", (int(S * K * scale), int(S * K * scale)), (0, 0, 0, 0))

    class SP(Pen):   # scaled pen
        def p(self, x, y):
            return ((x * scale + S * scale / 2) * K, (y * scale + S * scale * 0.55) * K)

    P = SP(img)
    sc = scale
    # glow halo
    halo = Image.new("RGBA", img.size, (0, 0, 0, 0))
    HP = SP(halo)
    HP.ell(0, -110, 250, 170, fill=(255, 220, 160, int(150 * hearts)))
    HP.ell(0, -90, 190, 130, fill=(255, 170, 210, int(170 * hearts)))
    img.paste(blur_rgba(halo, 40 * K * sc), (0, 0), blur_rgba(halo, 40 * K * sc))
    # handle
    P.arc(0, 0, 190, 270, 180, 360, fill=(200, 145, 95), width=34)
    P.arc(0, 0, 190, 270, 190, 350, fill=(235, 190, 140), width=14)
    # hearts pile
    rnd = random.Random(7)
    hl = Image.new("RGBA", img.size, (0, 0, 0, 0))
    HL = SP(hl)
    n = int(26 * hearts)
    for i in range(n):
        hx = rnd.uniform(-185, 185)
        top = 190 * (1 - (hx / 210) ** 2)
        hy = -rnd.uniform(10, top)
        bob = math.sin(t * 3 + i) * 6
        HL.heart(hx, hy + bob, rnd.uniform(34, 58), fill=HEART_COLS[i % len(HEART_COLS)],
                 rot=rnd.uniform(-0.5, 0.5), outline=(255, 255, 255, 200), width=3)
        HL.circ(hx - 14, hy - 12 + bob, 7, fill=(255, 255, 255, 200))
    glow_paste(img, hl, radius=18 * sc, strength=1)
    # basket body
    P.poly([(-215, 0), (215, 0), (170, 210), (-170, 210)], fill=(232, 186, 132), outline=(170, 115, 70), width=6)
    for row in range(4):
        y0 = 18 + row * 48
        for col in range(9):
            x = lerp(-205 + row * 11, 205 - row * 11, col / 8)
            if (row + col) % 2 == 0:
                P.rrect(x - 20, y0, x + 20, y0 + 36, 14, fill=(212, 160, 105))
    for row in range(4):
        P.line([(-210 + row * 11, 14 + row * 48), (210 - row * 11, 14 + row * 48)], fill=(185, 130, 82), width=4)
    P.rrect(-232, -26, 232, 26, 26, fill=(205, 150, 98), outline=(165, 110, 66), width=6)
    P.rrect(-220, -16, 220, -4, 6, fill=(240, 200, 150, 200))
    P.heart(0, 120, 36, fill=(255, 140, 180), outline=(255, 255, 255), width=4)
    if tilt:
        img = img.rotate(tilt, resample=Image.BICUBIC)
    return img


def paste_center(base, lay, cx, cy):
    base.paste(lay, (int(cx * K - lay.width / 2), int(cy * K - lay.height / 2)), lay)


# ---------------------------------------------------------------- scene 1
@lru_cache(maxsize=1)
def bg_room():
    img = vgrad([(0, (232, 212, 255)), (0.6, (255, 218, 236)), (0.6, (255, 214, 196)), (1, (250, 186, 172))])
    P = Pen(img)
    rnd = random.Random(3)
    for _ in range(40):  # wallpaper dots/hearts
        x, y = rnd.uniform(0, 1080), rnd.uniform(0, 1130)
        if rnd.random() < 0.5:
            P.circ(x, y, rnd.uniform(6, 12), fill=(255, 255, 255, 110))
        else:
            P.heart(x, y, rnd.uniform(12, 20), fill=(255, 170, 210, 110))
    # window with night sky
    P.rrect(90, 200, 430, 640, 40, fill=(255, 255, 255), outline=(220, 180, 230), width=8)
    P.rrect(110, 220, 410, 620, 30, fill=(120, 110, 210))
    P.circ(330, 320, 50, fill=(255, 245, 190))
    P.circ(352, 305, 46, fill=(120, 110, 210))
    for _ in range(14):
        P.star(rnd.uniform(130, 390), rnd.uniform(240, 600), rnd.uniform(6, 13), fill=(255, 250, 210))
    P.line([(260, 220), (260, 620)], fill=(255, 255, 255), width=10)
    P.line([(110, 420), (410, 420)], fill=(255, 255, 255), width=10)
    # picture frame
    P.rrect(640, 230, 960, 520, 26, fill=(255, 230, 160), outline=(230, 180, 110), width=8)
    P.rrect(670, 260, 930, 490, 14, fill=(255, 250, 240))
    P.heart(800, 380, 70, fill=(255, 140, 180))
    # lamp
    P.line([(1010, 1150), (1010, 760)], fill=(200, 160, 220), width=12)
    P.poly([(940, 760), (1080, 760), (1050, 640), (970, 640)], fill=(255, 230, 150))
    P.ell(1010, 1160, 50, 14, fill=(200, 160, 220))
    # rug
    P.ell(540, 1520, 470, 120, fill=(200, 230, 255), outline=(170, 200, 245), width=8)
    P.ell(540, 1520, 380, 85, fill=(220, 240, 255))
    draw_sofa(P)
    return img


def scene1(t):
    img = bg_room().copy()
    P = Pen(img)
    # lamp glow
    gl = Image.new("RGBA", img.size, (0, 0, 0, 0))
    Pen(gl).ell(1010, 760, 150, 120, fill=(255, 240, 170, 120))
    glow_paste(img, gl, 60, 1, sharp=False)

    burst = 3.0
    level = 1920 - (1920 - 640) * ease((t - 3.2) / 4.3) if t > 3.2 else 1950
    sit_y = 1000
    fy = sit_y
    if level < sit_y + 120:
        fy = level - 110 + math.sin(t * 3) * 12
    bob = math.sin(t * 2.4) * 6 if t < burst else 0
    shiver = 0.0
    if 1.2 < t < burst:
        k = ease((t - 1.2) / 1.6)
        shiver = math.sin(t * 70) * 5 * k
    fx = 540 + shiver

    # floating phone
    if t < burst:
        phone = (585 + shiver, 1150 + bob)
    else:
        a = t - burst
        py = min(1150 + 800 * a * a, level - 20 + math.sin(t * 3 + 1) * 10)
        phone = (585 + 260 * ease(a / 2.5) + 40 * math.sin(t), py)

    # --- fish
    kw = dict(t=t, face=0.0, look=(0.1, 0.9), eyes="open", mouth="o", tail_amp=0.15)
    if t < 1.2:
        kw.update(mouth="o", brows="sad", gloss=0.0)
    elif t < burst:
        k = ease((t - 1.2) / 1.6)
        kw.update(mouth="tremble", tremble=0.4 + 1.6 * k, gloss=0.3 + 0.7 * k, brows="sad")
    else:
        kw.update(mouth="wail", eyes="cry", tail_amp=0.45, tail_speed=9, look=(0, 0))
    paste_fish(img, fx, fy + bob, 190, **kw)
    if t < burst:   # fins hold phone in front
        draw_phone(P, *phone, t)
        for s in (-1, 1):
            P.poly(rot_ellipse(phone[0] + s * 70, phone[1] + 20, 45, 26, s * 0.9),
                   fill=FISH_FIN, outline=FISH_LINE, width=6)

    # --- tear fountains
    if t > burst:
        ey = fy - 0.15 * 190 + bob
        rnd = random.Random(11)
        rate = 70
        nb = int((t - burst) * rate)
        start = max(0, nb - 90)
        for i in range(start, nb):
            for s in (-1, 1):
                tb = burst + i / rate
                a = t - tb
                rr = random.Random(i * 2 + (s > 0))
                vx, vy, g = rr.uniform(300, 720), rr.uniform(950, 1450), 2600
                x = fx + s * 0.42 * 190 + s * (40 + vx * a)
                y = ey - vy * a + 0.5 * g * a * a
                if y > level + 10 or x < -50 or x > 1130:
                    continue
                rad = rr.uniform(13, 25) * (1 + 0.3 * math.sin(a * 20))
                P.circ(x, y, rad, fill=rgba(TEAR, 225))
                P.circ(x - rad * 0.3, y - rad * 0.35, rad * 0.3, fill=(255, 255, 255, 230))
        # stream arcs near eyes
        for s in (-1, 1):
            pts = [(fx + s * (0.42 * 190 + 40 + 520 * a), ey - 1200 * a + 1300 * a * a)
                   for a in np.linspace(0, 0.45, 12)]
            P.line(pts, fill=rgba((170, 225, 255), 150), width=30)

    # --- water pool
    if level < 1930:
        surf = [(x, level + 14 * math.sin(x / 70 + t * 4) + 8 * math.sin(x / 31 - t * 6))
                for x in range(-20, 1110, 30)]
        P.poly(surf + [(1100, 1930), (-20, 1930)], fill=(110, 190, 255, 120))
        P.poly([(x, y + 60) for x, y in surf] + [(1100, 1930), (-20, 1930)], fill=(80, 160, 240, 60))
        P.line(surf, fill=(225, 248, 255, 230), width=12)
        rnd = random.Random(5)
        for i in range(26):   # bubbles
            bx = rnd.uniform(0, 1080)
            sp = rnd.uniform(80, 220)
            by = 1920 - ((t * sp + rnd.uniform(0, 1500)) % 1500)
            if by > level + 30:
                P.circ(bx + 10 * math.sin(t * 3 + i), by, rnd.uniform(8, 18), outline=(240, 252, 255, 200), width=4)
        for i in range(8):    # surface sparkles
            sx = (i * 150 + t * 60) % 1080
            P.star(sx, level + 10 * math.sin(sx / 70 + t * 4) - 6, 14 * (0.6 + 0.4 * math.sin(t * 8 + i)),
                   fill=(255, 255, 255, 230))
        if t > 4.6:           # rubber duck floats by
            dx = 1180 - 220 * (t - 4.6)
            dy = level - 30 + math.sin(t * 3) * 8
            P.ell(dx, dy, 60, 40, fill=(255, 230, 110), outline=(230, 180, 60), width=5)
            P.circ(dx - 40, dy - 50, 34, fill=(255, 230, 110), outline=(230, 180, 60), width=5)
            P.poly([(dx - 72, dy - 52), (dx - 100, dy - 42), (dx - 70, dy - 36)], fill=(255, 150, 80))
            P.circ(dx - 50, dy - 58, 6, fill=(60, 40, 80))

    # --- WAAAH! comic text
    if burst < t < 5.6:
        a = t - burst
        sc = back(a / 0.35)
        wob = math.sin(t * 25) * 6
        alpha = 255 * (1 - clamp((t - 5.1) / 0.5))
        size = 150 * sc
        if size > 5:
            P.text(540 + wob, 360, "WAAAH!", size, fill=rgba((120, 200, 255), alpha),
                   stroke=10, stroke_fill=rgba((255, 255, 255), alpha))
    if 0.3 < t < 1.2:  # little notification ping
        k = back((t - 0.3) / 0.3)
        P.circ(660, 1020, 34 * k, fill=(255, 90, 130), outline=(255, 255, 255), width=5)
        P.text(660, 1022, "!", 44 * k, fill=(255, 255, 255))

    # camera: slow push-in on trembling lips, punch out on the burst + shake
    if t < burst:
        zoom = 1 + 0.32 * ease((t - 0.8) / 2.2)
        cam = (540, lerp(960, 1000, ease((t - 0.8) / 2.2)))
        shake = (0, 0)
    else:
        a = t - burst
        zoom = 1 + 0.32 * (1 - ease_out(a / 0.35))
        cam = (540, 960)
        amp = 22 * math.exp(-a * 1.4)
        shake = (amp * math.sin(t * 61), amp * math.cos(t * 47))
    return img, zoom, cam, shake


# ---------------------------------------------------------------- scene 2
ZODIAC = "♈♉♊♋♌♍♎♏♐♑♒♓"


@lru_cache(maxsize=1)
def bg_cosmos():
    img = vgrad([(0, (110, 90, 200)), (0.45, (215, 150, 230)), (0.8, (255, 190, 215)), (1, (255, 215, 225))])
    neb = Image.new("RGBA", img.size, (0, 0, 0, 0))
    NP = Pen(neb)
    rnd = random.Random(9)
    for _ in range(9):
        NP.ell(rnd.uniform(0, 1080), rnd.uniform(100, 1300), rnd.uniform(150, 320), rnd.uniform(90, 200),
               fill=rgba(rnd.choice(PASTELS), 110))
    neb = blur_rgba(neb, 70 * K)
    img.paste(neb, (0, 0), neb)
    P = Pen(img)
    # ringed planet + moon
    P.circ(880, 230, 70, fill=(255, 200, 150))
    P.arc(880, 235, 125, 30, 160, 380, fill=(255, 240, 200), width=12)
    P.circ(150, 1150, 40, fill=(200, 230, 255))
    P.circ(140, 1140, 10, fill=(170, 200, 240))
    return img


def cloud(P, cx, cy, s, col=(255, 255, 255), a=240):
    for dx, dy, r in ((-150, 10, 95), (-60, -40, 120), (60, -30, 115), (155, 15, 90), (0, 40, 120)):
        P.circ(cx + dx * s, cy + dy * s, r * s, fill=rgba(col, a))


def scene2(t):
    img = bg_cosmos().copy()
    P = Pen(img)
    rnd = random.Random(21)
    for i in range(70):  # twinkling stars
        x, y = rnd.uniform(0, 1080), rnd.uniform(0, 1400)
        tw = 0.5 + 0.5 * math.sin(t * rnd.uniform(2, 6) + i)
        P.star(x, y, rnd.uniform(5, 13) * (0.5 + tw * 0.7), fill=(255, 255, 240, int(120 + 135 * tw)))

    # zodiac line
    orbs = Image.new("RGBA", img.size, (0, 0, 0, 0))
    OP = Pen(orbs)
    pos = []
    for i, sym in enumerate(ZODIAC):
        x = 85 + i * (910 / 11)
        y = 520 + 70 * math.sin(i * 0.7 + t * 2.2) - 40 * math.cos((i - 5.5) / 5.5 * 1.5)
        k = back((t - 0.12 * i) / 0.35)
        pos.append((x, y))
        if k <= 0.01:
            continue
        col = PASTELS[i % len(PASTELS)]
        OP.circ(x, y, 50 * k, fill=rgba(col, 235), outline=(255, 255, 255, 240), width=4)
        OP.text(x, y + 2, sym, 54 * k, fill=(255, 255, 255), stroke=2, stroke_fill=rgba(IRIS, 200), bold=False)
        OP.circ(x - 14 * k, y - 18 * k, 7 * k, fill=(255, 255, 255, 200))
    glow_paste(img, orbs, radius=26, strength=2)

    # fish on its cloud
    fx, fy = 540, 1400
    cloud(P, 540, 1660, 1.6, col=(255, 240, 250))
    hold = t > 3.4
    give0, give1 = 1.9, 3.4
    if t > give0:
        # sparkle beams from every sign to the basket
        k = ease((t - give0) / (give1 - give0))
        if t < give1 + 0.4:
            bx, by = 540, lerp(560, 930, k)
            beam = Image.new("RGBA", img.size, (0, 0, 0, 0))
            BP = Pen(beam)
            al = 160 * (1 - clamp((t - give1) / 0.4))
            for (x, y) in pos:
                BP.line([(x, y), (bx, by - 120)], fill=(255, 250, 210, int(al)), width=6)
            glow_paste(img, beam, radius=14, strength=1)

    kw = dict(t=t, face=0.0, look=(0, -1), eyes="open", mouth="o", tail_amp=0.3, tail_speed=6)
    rot, sx_, sy_ = 0.0, 1.0, 1.0
    dx = 0
    if hold:
        a = t - 3.4
        kw.update(eyes="strain", mouth="strain", brows="strain", sweat=1.0, tail_speed=14, tail_amp=0.4,
                  fin_raise=0.9, look=(0, -0.6))
        rot = 9 * math.sin(a * 5.3)
        dx = 45 * math.sin(a * 2.7)
        sy_ = 0.86 + 0.05 * math.sin(a * 13)
        sx_ = 1.0 + (1 - sy_) * 0.6
    elif t > 1.0:
        kw.update(mouth="big_smile")
    paste_fish(img, fx + dx, fy, 170, rot=rot, sx=sx_, sy=sy_, **kw)
    cloud(P, 540, 1790, 1.3, col=(255, 250, 255), a=250)

    if t > give0:
        k = ease((t - give0) / (give1 - give0))
        if not hold:
            bx, by = 540, lerp(560, 950, k)
            sc = lerp(0.15, 1.0, back((t - give0) / 0.6))
            tilt = 0
        else:
            a = t - 3.4
            drop = 70 * math.exp(-a * 3) * math.sin(a * 18)       # thud & bounce
            bx = 540 + dx * 1.25 - 30 * math.sin(a * 5.3 - 0.4)
            by = 950 + 40 * (1 - math.exp(-a * 6)) + drop + (1 - sy_) * 300
            sc = 1.0
            tilt = -13 * math.sin(a * 5.3 - 0.5)
        lay = draw_basket(sc * 0.95, t, tilt=tilt)
        paste_center(img, lay, bx, by)
        # hearts tumbling off the basket
        if hold:
            for i in range(14):
                ph = ((t - 3.4) * 0.9 + i / 14) % 1.0
                rr = random.Random(100 + i)
                side = -1 if i % 2 else 1
                hx = bx + side * (rr.uniform(60, 200) + ph * rr.uniform(150, 330))
                hy = by - 150 - 260 * ph + 900 * ph * ph
                P.heart(hx, hy, rr.uniform(22, 36), fill=rgba(HEART_COLS[i % 5], 255 * (1 - ph * 0.6)),
                        rot=ph * 4 * side, outline=(255, 255, 255, 200), width=2)
        if hold and t > 4.5:
            k2 = back((t - 4.5) / 0.3)
            P.text(880, 1120 + 6 * math.sin(t * 20), "!!", 90 * k2, fill=(255, 120, 160), stroke=8,
                   stroke_fill=(255, 255, 255))
            P.text(540, 240, "too much love?!", 64 * k2, fill=(255, 255, 255), stroke=8,
                   stroke_fill=(200, 110, 220))
    zoom = 1.0 + 0.05 * ease(t / 6)
    cam = (540, 960)
    shake = (0, 0)
    if hold:
        a = t - 3.4
        amp = 14 * math.exp(-a * 4)
        shake = (amp * math.sin(t * 60), amp * math.cos(t * 53))
    return img, zoom, cam, shake


# ---------------------------------------------------------------- scene 3
WX0, WY0, WX1, WY1 = 70, 300, 1010, 1120


@lru_cache(maxsize=1)
def bg_bus():
    img = vgrad([(0, (190, 175, 235)), (0.6, (175, 160, 225)), (1, (150, 135, 205))])
    P = Pen(img)
    P.rrect(-20, 60, 1100, 140, 30, fill=(225, 215, 250))           # ceiling rail
    P.line([(0, 170), (1080, 170)], fill=(240, 220, 140), width=14)  # grab rail
    P.rrect(WX0 - 30, WY0 - 30, WX1 + 30, WY1 + 30, 80, fill=(245, 240, 255), outline=(200, 190, 235), width=8)
    P.rrect(0, 1190, 1080, 1260, 20, fill=(200, 185, 240))
    for i in range(6):
        P.line([(i * 200, 1300), (i * 200 + 120, 1900)], fill=(165, 150, 215), width=6)
    return img


@lru_cache(maxsize=1)
def window_mask():
    m = Image.new("L", (int((WX1 - WX0) * K), int((WY1 - WY0) * K)), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, m.width - 1, m.height - 1], radius=60 * K, fill=255)
    return m


def buildings(P, t, speed, seed, base_y, hmin, hmax, wmin, wmax, alpha, lights=True):
    rnd = random.Random(seed)
    blds = []
    x = 0
    while x < 2600:
        w = rnd.uniform(wmin, wmax)
        blds.append((x, w, rnd.uniform(hmin, hmax), rnd.choice(PASTELS), rnd.random()))
        x += w + rnd.uniform(5, 30)
    total = x
    off = (t * speed) % total
    for bx, w, h, col, r in blds:
        for rep in (0, total):
            x0 = bx - off + rep
            if x0 > (WX1 - WX0) + 50 or x0 + w < -50:
                continue
            c = lerpc(col, (170, 160, 210), 0.35)
            P.rrect(x0, base_y - h, x0 + w, base_y + 20, 14, fill=rgba(c, alpha))
            if r < 0.4:
                P.poly([(x0, base_y - h + 10), (x0 + w / 2, base_y - h - w * 0.35), (x0 + w, base_y - h + 10)],
                       fill=rgba(c, alpha))
            if lights:
                for wy in range(int(base_y - h + 30), int(base_y - 10), 46):
                    for wx in range(int(x0 + 16), int(x0 + w - 24), 38):
                        if hrand(seed, int(bx), wx - int(x0), wy) < 0.55:
                            P.rrect(wx, wy, wx + 20, wy + 26, 5, fill=(255, 240, 170, int(alpha * 0.9)))


def scene3(t):
    img = bg_bus().copy()
    P = Pen(img)
    bump = math.sin(t * 9) * 4 + (8 if (t % 1.7) < 0.08 else 0)

    # ---- window content
    win = Image.new("RGBA", window_mask().size, (0, 0, 0, 255))
    winrgb = vgrad([(0, (125, 120, 190)), (0.6, (185, 160, 215)), (1, (215, 180, 220))], win.width, win.height)
    win.paste(winrgb, (0, 0))
    WP = Pen(win)
    buildings(WP, t, 140, 1, 640, 250, 480, 110, 200, 150, lights=False)
    buildings(WP, t, 420, 2, 760, 180, 420, 130, 230, 255)
    # street lights rushing past (bokeh)
    bok = Image.new("RGBA", win.size, (0, 0, 0, 0))
    BKP = Pen(bok)
    for i in range(7):
        x = (i * 260 - t * 900) % 1820 - 300
        BKP.line([(x, 820), (x, 450)], fill=(120, 110, 170), width=12)
        BKP.circ(x + 40, 445, 34, fill=(255, 230, 170, 230))
    rnd = random.Random(4)
    for i in range(16):
        x = (rnd.uniform(0, 1800) - t * rnd.uniform(200, 600)) % 1200 - 100
        BKP.circ(x, rnd.uniform(80, 700), rnd.uniform(18, 45), fill=rgba(rnd.choice(PASTELS), 150))
    glow_paste(win, bok, radius=18, strength=1)
    # rain streaks
    for i in range(130):
        rr = random.Random(i)
        sp = rr.uniform(1500, 2300)
        x = (rr.uniform(0, 1400) - t * 500) % 1200 - 60
        y = (rr.uniform(0, 900) + t * sp) % 900 - 60
        WP.line([(x, y), (x - 26, y + 70)], fill=(235, 240, 255, 150), width=3, round_caps=False)
    # droplets sliding on the glass
    for i in range(22):
        rr = random.Random(500 + i)
        x = rr.uniform(20, 920)
        sp = rr.uniform(40, 140)
        y = (rr.uniform(0, 820) + t * sp) % 860 - 20
        rad = rr.uniform(7, 15)
        WP.line([(x, y - rad * 5), (x, y)], fill=(230, 240, 255, 80), width=rad * 0.8)
        WP.circ(x, y, rad, fill=(225, 240, 255, 150), outline=(255, 255, 255, 200), width=2)
    win.putalpha(window_mask())
    img.paste(win, (int(WX0 * K), int((WY0 + bump * 0.3) * K)), win)
    P.rrect(WX0, WY0, WX1, WY1, 60, outline=(255, 255, 255), width=14)
    P.line([((WX0 + WX1) / 2, WY0), ((WX0 + WX1) / 2, WY1)], fill=(245, 240, 255), width=18)
    P.line([(WX0 + 30, WY0 + 40), (WX0 + 160, WY0 + 260)], fill=(255, 255, 255, 90), width=26)

    # hand straps swinging
    for i, x in enumerate((180, 420, 660, 900)):
        sw = math.sin(t * 2.6 + i * 0.8) * 0.22 + 0.12
        ex, ey = x + 120 * math.sin(sw), 170 + 120 * math.cos(sw)
        P.line([(x, 170), (ex, ey)], fill=(240, 220, 140), width=10)
        P.circ(ex, ey + 22, 26, outline=(250, 235, 170), width=10)
    # pole + seat
    P.rrect(120, 160, 156, 1920, 16, fill=(250, 225, 140), outline=(220, 190, 110), width=4)
    P.rrect(420, 1430, 1100, 1560, 50, fill=(130, 215, 205), outline=(90, 170, 165), width=6)
    P.rrect(820, 1000, 1110, 1480, 60, fill=(150, 225, 215), outline=(90, 170, 165), width=6)

    # wind streaks blowing in from the window
    wl = Image.new("RGBA", img.size, (0, 0, 0, 0))
    WLP = Pen(wl)
    for i in range(9):
        rr = random.Random(900 + i)
        ph = (t * rr.uniform(0.9, 1.5) + rr.random()) % 1.0
        y = rr.uniform(950, 1450)
        x = lerp(250, 1100, ph)
        pts = [(x + k * 30, y + 20 * math.sin(k * 0.6 + t * 6 + i)) for k in range(8)]
        WLP.line(pts, fill=(255, 255, 255, int(200 * math.sin(ph * math.pi))), width=7)
    img.paste(wl, (0, 0), wl)

    # the dramatic fish
    fy = 1240 + bump
    kw = dict(t=t, face=-1.0, look=(-1.0, -0.15), eyes="open", mouth="pout", lid=0.42, brows=None,
              tail_amp=0.35, tail_speed=11, wind=1.0, blush=0.7, gloss=0.25)
    paste_fish(img, 650, fy, 210, **kw)
    # single glinting tear rolling down
    ph = (t * 0.45) % 1.0
    tx, ty = 650 - 0.2 * 210 - 0.42 * 210 + 10, fy - 0.0 * 210 + 30 + ph * 150
    P.poly([(tx, ty - 26), (tx - 13, ty), (tx + 13, ty)], fill=rgba(TEAR, 230))
    P.circ(tx, ty + 2, 13, fill=rgba(TEAR, 230))
    P.star(tx - 4, ty - 4, 14 * (0.6 + 0.4 * math.sin(t * 9)), fill=(255, 255, 255))
    # floating music notes
    for i in range(4):
        ph = (t * 0.35 + i / 4) % 1.0
        x = 880 + 50 * math.sin(ph * 6 + i)
        y = 1100 - ph * 500
        P.text(x, y, "♪♫"[i % 2], 70, fill=(255, 255, 255, int(255 * math.sin(ph * math.pi))), bold=False,
               stroke=3, stroke_fill=(200, 140, 230, int(200 * math.sin(ph * math.pi))))

    # music-video lighting: magenta/teal wash + flare
    wash = Image.new("RGBA", img.size, (0, 0, 0, 0))
    WSP = Pen(wash)
    WSP.ell(150, 400, 420, 420, fill=(255, 120, 220, 70))
    WSP.ell(1000, 1700, 500, 380, fill=(120, 230, 255, 60))
    fl = 0.5 + 0.5 * math.sin(t * 1.3)
    WSP.circ(260 + 80 * fl, 420, 70, fill=(255, 255, 255, int(70 * fl)))
    WSP.circ(520 + 40 * fl, 760, 30, fill=(255, 220, 255, int(70 * fl)))
    WSP.circ(700, 930, 50, fill=(220, 255, 255, int(50 * fl)))
    wash = blur_rgba(wash.resize((CW // 4, CH // 4)), 25).resize(img.size)
    img.paste(wash, (0, 0), wash)

    zoom = 1.0 + 0.18 * ease(t / 6)
    cam = (lerp(540, 600, ease(t / 6)), lerp(960, 1080, ease(t / 6)))
    shake = (0, bump * 0.8)
    return img, zoom, cam, shake


# ---------------------------------------------------------------- scene 4
def draw_bus(P, x, y, door_open):
    """Front-3/4 side view, x = bus left edge, y = roof line."""
    w, h = 980, 470
    P.rrect(x, y, x + w, y + h, 70, fill=(255, 222, 120), outline=(225, 170, 70), width=8)
    P.rrect(x, y + h - 120, x + w, y + h - 70, 0, fill=(255, 175, 160))
    for i in range(4):
        wx = x + 60 + i * 190
        P.rrect(wx, y + 60, wx + 150, y + 230, 30, fill=(190, 225, 255), outline=(255, 255, 255), width=6)
        P.line([(wx + 25, y + 85), (wx + 70, y + 170)], fill=(255, 255, 255, 140), width=10)
    dx = x + w - 200
    P.rrect(dx, y + 60, dx + 140, y + h - 20, 26, fill=(170, 210, 250) if not door_open else (110, 90, 160),
            outline=(225, 170, 70), width=6)
    if door_open:
        P.rrect(dx - 20, y + 60, dx + 15, y + h - 20, 10, fill=(190, 225, 255))
        P.rrect(dx + 125, y + 60, dx + 160, y + h - 20, 10, fill=(190, 225, 255))
    P.circ(x + w - 20, y + h - 90, 26, fill=(255, 250, 200), outline=(225, 170, 70), width=5)
    P.heart(x + 420, y + 300, 34, fill=(255, 120, 160), outline=(255, 255, 255), width=4)
    for wx in (x + 180, x + w - 260):
        P.circ(wx, y + h + 10, 72, fill=(110, 90, 150))
        P.circ(wx, y + h + 10, 32, fill=(220, 210, 240))


def scene4(t):
    clear = ease((t - 0.4) / 1.4)
    img = vgrad([(0, lerpc((150, 145, 200), (150, 210, 255), clear)),
                 (0.55, lerpc((200, 180, 220), (255, 215, 235), clear)),
                 (0.64, lerpc((200, 180, 220), (255, 225, 240), clear)),
                 (0.64, (205, 195, 230)), (1, (235, 215, 240))])
    P = Pen(img)
    # sun
    if clear > 0:
        sl = Image.new("RGBA", img.size, (0, 0, 0, 0))
        SLP = Pen(sl)
        SLP.circ(860, 300, 95, fill=(255, 240, 160, int(255 * clear)))
        for i in range(10):
            a = i / 10 * 2 * math.pi + t * 0.5
            SLP.line([(860 + 125 * math.cos(a), 300 + 125 * math.sin(a)),
                      (860 + 165 * math.cos(a), 300 + 165 * math.sin(a))],
                     fill=(255, 235, 150, int(220 * clear)), width=14)
        glow_paste(img, sl, 50, 2)
    # rainbow sweeps in
    rb = ease((t - 1.0) / 1.4)
    if rb > 0:
        cols = [(255, 140, 160), (255, 190, 140), (255, 235, 150), (170, 235, 180), (160, 205, 255), (205, 170, 255)]
        for i, c in enumerate(cols):
            rr = 620 - i * 34
            P.arc(540, 1190, rr, rr * 0.95, 180, 180 + 180 * rb, fill=rgba(c, 230), width=36)
        cloud(P, 540 - 600 + 40, 1120, 0.9)
        if rb > 0.95:
            cloud(P, 540 + 560, 1120, 0.9)
    # skyline silhouettes
    rnd = random.Random(33)
    x = -20
    while x < 1100:
        w = rnd.uniform(110, 190)
        hh = rnd.uniform(150, 330)
        P.rrect(x, 1225 - hh, x + w, 1240, 18, fill=lerpc((215, 200, 240), rnd.choice(PASTELS), 0.35))
        x += w + 12
    # sidewalk + bus stop sign
    P.rrect(-20, 1225, 1100, 1300, 0, fill=(245, 225, 245))
    P.line([(110, 1300), (110, 900)], fill=(180, 160, 220), width=16)
    P.circ(110, 880, 64, fill=(160, 205, 255), outline=(255, 255, 255), width=8)
    P.text(110, 882, "BUS", 34, fill=(255, 255, 255))
    # puddles
    P.ell(800, 1560, 180, 36, fill=(190, 220, 255, 180))
    P.ell(260, 1720, 130, 26, fill=(190, 220, 255, 180))

    # bus drives in and stops
    arrive = ease_out(t / 1.3)
    bus_x = lerp(1150, 30, arrive)
    rock = math.sin(t * 14) * 8 * math.exp(-max(0, t - 1.3) * 5) if t > 1.2 else 0
    draw_bus(P, bus_x, 760 + rock, door_open=t > 1.5)

    # the fish hops out with the basket hugged
    if t > 1.6:
        door_x = bus_x + 980 - 130
        k = clamp((t - 1.6) / 0.8)
        hx = lerp(door_x, 540, k)
        hy = lerp(1080, 1420, k) - 420 * math.sin(k * math.pi)
        land = t - 2.4
        sy_ = 1.0
        if land > 0:
            sy_ = 1 - 0.18 * math.exp(-land * 6) * math.cos(land * 20)
            hy = 1420 - abs(math.sin(land * 3.2)) * 40 * (land > 0.6)
        eyes = "happy" if t < 3.2 else "wink"
        kw = dict(t=t, face=0.0, look=(0.2, 0.1), eyes=eyes, mouth="big_smile", tail_amp=0.4, tail_speed=10,
                  fin_raise=-0.3, blush=1.3)
        paste_fish(img, hx, hy, 190, sx=1 + (1 - sy_) * 0.6, sy=sy_, **kw)
        lay = draw_basket(0.62, t, tilt=6 * math.sin(t * 4))
        paste_center(img, lay, hx + 10, hy + 160)
        for s in (-1, 1):  # fins hugging the basket
            P.poly(rot_ellipse(hx + s * 140, hy + 150, 52, 28, -s * 0.6),
                   fill=FISH_FIN, outline=FISH_LINE, width=6)
        # heart fireworks
        if t > 2.5:
            hl = Image.new("RGBA", img.size, (0, 0, 0, 0))
            HLP = Pen(hl)
            for burst_i, tb in enumerate((2.5, 3.3, 4.1)):
                a = t - tb
                if a < 0 or a > 1.6:
                    continue
                for i in range(16):
                    ang = i / 16 * 2 * math.pi + burst_i
                    rr = random.Random(burst_i * 50 + i)
                    sp = rr.uniform(380, 620)
                    d = sp * ease_out(a / 1.2)
                    x0 = 540 + (burst_i - 1) * 220
                    y0 = 1150 - burst_i * 60
                    HLP.heart(x0 + d * math.cos(ang), y0 + d * math.sin(ang) + 120 * a * a, 30 * (1 - a / 1.8),
                              fill=rgba(HEART_COLS[i % 5], 255 * (1 - a / 1.6)), rot=ang)
            glow_paste(img, hl, 16, 1)
        if t > 3.2:   # wink sparkle
            k2 = back((t - 3.2) / 0.3)
            P.star(hx + 150, hy - 150, 46 * k2 * (0.8 + 0.2 * math.sin(t * 12)), fill=(255, 255, 255))
            P.star(hx + 200, hy - 90, 22 * k2, fill=(255, 250, 200))

    # rain fading out
    if clear < 1:
        for i in range(90):
            rr = random.Random(i + 77)
            x = (rr.uniform(0, 1300) - t * 300) % 1140 - 30
            y = (rr.uniform(0, 1920) + t * rr.uniform(1500, 2200)) % 1980 - 60
            P.line([(x, y), (x - 18, y + 60)], fill=(240, 245, 255, int(160 * (1 - clear))), width=3, round_caps=False)

    # end title
    if t > 3.0:
        k = back((t - 3.0) / 0.45)
        wob = math.sin(t * 3) * 6
        P.text(540, 330 + wob, "the stars", 110 * k, fill=(255, 255, 255), stroke=12, stroke_fill=(255, 120, 175))
        P.text(540, 470 + wob, "got you ♥", 110 * k, fill=(255, 255, 255), stroke=12, stroke_fill=(190, 120, 240))

    zoom = 1.0
    cam = (540, 960)
    if t > 2.4:
        zoom = 1 + 0.1 * ease((t - 2.4) / 2)
        cam = (540, lerp(960, 1080, ease((t - 2.4) / 2)))
    return img, zoom, cam, (0, 0)


# ---------------------------------------------------------------- compositor
def render(T):
    if T < S2:
        img, zoom, cam, shake = scene1(T - S1)
    elif T < S3:
        img, zoom, cam, shake = scene2(T - S2)
    elif T < S4:
        img, zoom, cam, shake = scene3(T - S3)
    else:
        img, zoom, cam, shake = scene4(T - S4)
    img.paste(vignette(), (0, 0), vignette())
    # camera crop
    cw, ch = W / zoom, H / zoom
    cx = clamp(cam[0] + shake[0], cw / 2, W - cw / 2)
    cy = clamp(cam[1] + shake[1], ch / 2, H - ch / 2)
    box = ((cx - cw / 2) * K, (cy - ch / 2) * K, (cx + cw / 2) * K, (cy + ch / 2) * K)
    out = img.resize((W, H), Image.LANCZOS, box=box)
    # transitions: sparkly white flash at each cut
    for b in (S2, S3, S4):
        d = abs(T - b)
        if d < 0.22:
            a = int(255 * (1 - d / 0.22) ** 1.5)
            flash = Image.new("RGB", (W, H), (255, 245, 252))
            out = Image.blend(out, flash, a / 255)
    # iris-out ending
    if T > DUR - 0.75:
        k = ease((T - (DUR - 0.75)) / 0.6)
        rad = lerp(1300, 0, k)
        mask = Image.new("L", (W, H), 255)
        md = ImageDraw.Draw(mask)
        cx2, cy2 = 540, 1150
        if rad > 1:
            md.ellipse([cx2 - rad, cy2 - rad, cx2 + rad, cy2 + rad], fill=0)
        pink = Image.new("RGB", (W, H), (255, 190, 215))
        out.paste(pink, (0, 0), mask)
        if k > 0.85:
            d = ImageDraw.Draw(out, "RGBA")
            s = 70 * back((k - 0.85) / 0.15)
            d.polygon([(cx2 + s * x, cy2 + s * y) for x, y in HEART_UNIT], fill=(255, 255, 255))
    return out


def render_bytes(i):
    return render(i / FPS).tobytes()


# ---------------------------------------------------------------- audio
SR = 44100


def make_audio(path):
    n = int(DUR * SR)
    mix = np.zeros(n)
    tt = np.arange(n) / SR

    def note_freq(m):
        return 440.0 * 2 ** ((m - 69) / 12)

    def add(start, sig, gain=1.0):
        i0 = int(start * SR)
        if i0 >= n:
            return
        sig = sig[: n - i0]
        mix[i0:i0 + len(sig)] += sig * gain

    def env(length, a=0.005, d=0.25):
        x = np.arange(int(length * SR)) / SR
        e = np.minimum(1, x / a) * np.exp(-x / d)
        return x, e

    def pluck(m, length=0.35, d=0.12, kind="tri"):
        x, e = env(length, d=d)
        f = note_freq(m)
        if kind == "tri":
            s = 2 / np.pi * np.arcsin(np.sin(2 * np.pi * f * x))
        elif kind == "sq":
            s = np.sign(np.sin(2 * np.pi * f * x)) * 0.5
        else:
            s = np.sin(2 * np.pi * f * x) + 0.3 * np.sin(4 * np.pi * f * x) * np.exp(-x * 8)
        return s * e

    def bell(m, length=1.2):
        x, e = env(length, a=0.002, d=0.5)
        f = note_freq(m)
        return (np.sin(2 * np.pi * f * x) + 0.4 * np.sin(2 * np.pi * f * 2.76 * x) * np.exp(-x * 4)) * e

    beat = 0.25   # 120 bpm eighth notes
    # --- scene 1 intro: cute, a bit wistful (0-3s)
    mel = [72, 76, 79, 76, 74, 72, 71, 72, 74, 72, 71, 69]
    for i, m in enumerate(mel):
        add(i * beat, pluck(m, 0.3, 0.14), 0.25)
    for i, m in enumerate([48, 55, 53, 55, 45, 52]):
        add(i * 0.5, pluck(m, 0.45, 0.2, "sine"), 0.35)
    # trembling violin-ish vibrato (1.2-3.0)
    x = np.arange(int(1.8 * SR)) / SR
    f = note_freq(76) * (1 + 0.02 * np.sin(2 * np.pi * 9 * x))
    ph = 2 * np.pi * np.cumsum(f) / SR
    add(1.2, np.sin(ph) * np.minimum(1, x / 0.8) * 0.5 * (1 + 0.5 * np.sin(2 * np.pi * 9 * x)), 0.18)
    # WAAAH wail at 3.0
    x = np.arange(int(1.6 * SR)) / SR
    f = 620 * np.exp(-x * 0.35) * (1 + 0.04 * np.sin(2 * np.pi * 7 * x))
    ph = 2 * np.pi * np.cumsum(f) / SR
    wail = (np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.25 * np.sin(3 * ph)) * np.minimum(1, x / 0.05) * np.exp(-x * 0.8)
    add(3.0, wail, 0.35)
    # sad-trombone comedy after the burst
    for i, (m, ln) in enumerate([(55, 0.45), (54, 0.45), (53, 0.45), (52, 1.3)]):
        x = np.arange(int(ln * SR)) / SR
        f = note_freq(m) * (1 + (0.03 * np.sin(2 * np.pi * 6 * x) if ln > 1 else 0))
        ph = 2 * np.pi * np.cumsum(f) / SR
        s = (np.sin(ph) + 0.6 * np.sin(2 * ph) + 0.3 * np.sin(3 * ph)) * np.minimum(1, x / 0.03) * np.exp(-x * 0.9)
        add(4.4 + i * 0.5, s, 0.22)
    # water: gushing noise + bloops
    rng = np.random.default_rng(1)
    noise = rng.standard_normal(n)
    lp = np.convolve(noise, np.ones(40) / 40, mode="same")
    gush = np.clip((tt - 3.0) / 0.3, 0, 1) * np.clip((7.5 - tt) / 0.3, 0, 1) * (0.6 + 0.4 * np.sin(tt * 9))
    mix += lp * gush * 0.5
    for i in range(14):
        st = 3.2 + i * 0.3 + rng.uniform(0, 0.15)
        x = np.arange(int(0.12 * SR)) / SR
        f = rng.uniform(300, 600) * (1 + x * 12)
        add(st, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 30), 0.15)
    # bouncy tuba groove in the flood
    for i, m in enumerate([36, 43, 41, 43, 36, 43, 40, 43]):
        add(5.5 + i * 0.25, pluck(m, 0.25, 0.1, "sq"), 0.18)

    # --- scene 2: dreamy cosmos chimes (7.5-13.5)
    for i in range(12):
        add(S2 + 0.12 * i, bell(84 + [0, 2, 4, 7, 9, 12][i % 6]), 0.12)
    pad_notes = [60, 64, 67, 71]
    x = np.arange(int(6 * SR)) / SR
    pad = sum(np.sin(2 * np.pi * note_freq(m) * x) + 0.3 * np.sin(2 * np.pi * note_freq(m) * 1.003 * x)
              for m in pad_notes)
    add(S2, pad * np.minimum(1, x / 1) * np.minimum(1, (6 - x) / 0.3) * 0.05)
    for i in range(12):   # sparkle arpeggio while handing over
        add(S2 + 1.9 + i * 0.12, bell(79 + [0, 4, 7, 12][i % 4], 0.6), 0.1)
    # thud + boing when the basket lands
    x = np.arange(int(0.5 * SR)) / SR
    add(S2 + 3.4, np.sin(2 * np.pi * 70 * x * (1 - x)) * np.exp(-x * 9), 0.7)
    f = 220 + 140 * np.sin(2 * np.pi * 8 * x) * np.exp(-x * 4)
    add(S2 + 3.45, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 3), 0.25)
    # strain wobble music
    for i, m in enumerate([48, 47, 48, 47, 48, 50, 48, 47, 45, 47]):
        add(S2 + 3.6 + i * 0.24, pluck(m, 0.24, 0.12, "sq"), 0.15)
        add(S2 + 3.6 + i * 0.24, pluck(m + 24, 0.2, 0.08), 0.08)

    # --- scene 3: rainy music-video drama (13.5-19.5)
    rain = np.convolve(rng.standard_normal(n), np.ones(6) / 6, mode="same")
    rain_env = np.clip((tt - S3) / 0.3, 0, 1) * np.clip((S4 + 1.0 - tt) / 1.0, 0, 1)
    mix += rain * rain_env * 0.12
    chords = [(57, 60, 64), (53, 57, 60), (48, 52, 55), (55, 59, 62)]
    for ci, ch in enumerate(chords):
        x = np.arange(int(1.5 * SR)) / SR
        s = sum(sum(np.sin(2 * np.pi * note_freq(m) * k * x) / k for k in (1, 2, 3)) for m in ch)
        add(S3 + ci * 1.5, s * np.minimum(1, x / 0.15) * np.exp(-x * 0.7) * 0.06)
        add(S3 + ci * 1.5, pluck(ch[0] - 12, 1.4, 0.6, "sine"), 0.3)
    for i in range(12):  # slow heartbeat kick
        x = np.arange(int(0.3 * SR)) / SR
        add(S3 + i * 0.5, np.sin(2 * np.pi * 55 * x * (1 - 2 * x)) * np.exp(-x * 14), 0.6)
    drama = [76, 74, 72, 71, 72, 74, 76, 79]
    for i, m in enumerate(drama):
        add(S3 + 0.75 + i * 0.66, bell(m, 0.9), 0.12)

    # --- scene 4: happy ending (19.5-25)
    x = np.arange(int(0.6 * SR)) / SR
    add(S4 + 1.25, rng.standard_normal(len(x)) * np.exp(-x * 6) * 0.2)   # bus brakes "pssh"
    for i, m in enumerate([72, 76, 79, 84, 79, 84, 88, 84, 88, 91]):
        add(S4 + 1.6 + i * 0.25, pluck(m, 0.3, 0.14), 0.2)
    for i, m in enumerate([48, 55, 52, 55, 53, 57, 55, 59, 48, 55]):
        add(S4 + 1.6 + i * 0.25, pluck(m, 0.25, 0.12, "sine"), 0.3)
    for tb in (2.5, 3.3, 4.1):
        for k in range(5):
            add(S4 + tb + k * 0.05, bell(88 + k * 2, 0.5), 0.07)
    add(S4 + 3.2, bell(96, 1.5), 0.15)     # wink ding
    add(S4 + 4.6, bell(84, 1.2), 0.1)
    add(S4 + 4.6, bell(88, 1.2), 0.1)
    add(S4 + 4.6, bell(91, 1.2), 0.1)

    # simple echo + normalise
    d = int(0.18 * SR)
    wet = np.zeros(n)
    wet[d:] = mix[:-d] * 0.25
    mix = mix + wet
    mix = mix / (np.max(np.abs(mix)) + 1e-9) * 0.85
    fade = np.minimum(1, np.minimum(tt / 0.05, (DUR - tt) / 0.4))
    mix *= fade
    data = (mix * 32767).astype(np.int16)
    stereo = np.stack([data, data], axis=1)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(stereo.tobytes())


def main():
    if len(sys.argv) >= 2 and sys.argv[1] == "--still":
        render(float(sys.argv[2])).save(sys.argv[3])
        return
    here = os.path.dirname(os.path.abspath(__file__))
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, "crying_fish_short.mp4")
    wav = out.rsplit(".", 1)[0] + "_audio.wav"
    make_audio(wav)
    nframes = int(DUR * FPS)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
           "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", "20",
           "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    with Pool(os.cpu_count()) as pool:
        for i, b in enumerate(pool.imap(render_bytes, range(nframes), chunksize=2)):
            proc.stdin.write(b)
            if i % 60 == 0:
                print(f"frame {i}/{nframes}", flush=True)
    proc.stdin.close()
    proc.wait()
    os.remove(wav)
    print("wrote", out)


if __name__ == "__main__":
    main()
