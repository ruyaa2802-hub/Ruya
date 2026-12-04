"""Terlik Sınavı — çekim betiği.

Kullanım:
  python terlik.py <cekim> still <kare> [genislik] [ornek]   -> önizleme karesi
  python terlik.py <cekim> anim [genislik] [ornek]           -> tüm kareler
Çekimler: s1 s2 s3a s3b s3c s4 s5 s6 s7
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector, Quaternion  # noqa: E402
import lib  # noqa: E402
from lib import (reach, make_bug, pos, lids, blink, mouth, head, body_scale, ant, leg, idle, walk_legs, key, empty,  # noqa: E402
                 LID_OPEN, LID_WIDE, LID_HALF, LID_CLOSED)
import sets  # noqa: E402

SHOT = sys.argv[1]
MODE = sys.argv[2]
if MODE == "still":
    STILL_F = int(sys.argv[3]); rest = sys.argv[4:]
else:
    rest = sys.argv[3:]
RES_W = int(rest[0]) if len(rest) > 0 else 540
SAMPLES = int(rest[1]) if len(rest) > 1 else 32
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "render", "terlik")

LENGTHS = dict(s1=48, s2=72, s3a=31, s3b=31, s3c=34, s4=48, s5=48, s6=72, s7=72)
N = LENGTHS[SHOT]

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 24
sc.frame_start, sc.frame_end = 1, N
R = math.radians


def mom_at(x, y, rz=0.0):
    return make_bug("anne", (x, y, 0), R(rz), 1.0, "#6E3924", "#B86B1E", head_r=0.42, eye_r=0.15,
                    lashes=True, scarf=True)


def baby_at(x, y, rz=0.0):
    return make_bug("yavru", (x, y, 0), R(rz), 0.62, "#D9A066", "#3A2010", head_r=0.56, eye_r=0.23,
                    bib=True, curl=True, leg_dark="#9C6A3A")


# ---------------------------------------------------------------- kamera
rig = empty("kamera_rig", (0, 0, 0))
bpy.ops.object.camera_add(location=(0, -5, 1))
cam = bpy.context.object; sc.camera = cam
lib.set_parent(cam, rig)
focus = empty("odak", (0, 0, 0.8))
cam.data.dof.use_dof = True
cam.data.dof.focus_object = focus
cam.data.dof.aperture_fstop = 0.6
tr = cam.constraints.new("TRACK_TO"); tr.target = focus; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"


def C(f, loc, look, lens=38, fstop=None):
    key(cam, f, location=Vector(loc))
    key(focus, f, location=Vector(look))
    cam.data.lens = lens; cam.data.keyframe_insert("lens", frame=f)
    if fstop:
        cam.data.dof.aperture_fstop = fstop; cam.data.dof.keyframe_insert("aperture_fstop", frame=f)


def shake(f0, n=6, amp=0.08):
    key(rig, f0 - 1, location=Vector((0, 0, 0)))
    for i in range(n):
        a = amp * (1 - i / n)
        key(rig, f0 + i, location=Vector(((-1) ** i * a, 0, (-1) ** (i + 1) * a * 0.7)))
    key(rig, f0 + n, location=Vector((0, 0, 0)))


def start(ch, x, y, rz=None):
    pos(ch, 1, x, y, rz=rz)
    lids(ch, 1, LID_OPEN)
    mouth(ch, 1, "smile")
    head(ch, 1)
    ant(ch, 1)


# ================================================================= ÇEKİMLER
if SHOT == "s1":
    # Aşırı yakın yavru gözleri -> whip zoom-out: annenin elinde antrenman terliği
    candles = sets.build_yuva(); sets.animate_candles(candles, 1, N)
    baby = baby_at(0.4, 0.0, 0); mom = mom_at(-1.0, 0.8, 25)
    start(baby, 0.4, 0.0); start(mom, -1.0, 0.8)
    pom = sets.training_slipper((0.45, -0.05, 1.45), stick_len=1.3)
    d = Vector((-1.0, 0.8, 1.15)) - Vector((0.45, -0.05, 1.45))
    pom.rotation_mode = "QUATERNION"
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    for f in range(1, N + 1, 4):   # anne ponponu sallar
        wob = Quaternion(Vector((1, 0, 0)), R(6 * math.sin(f * 0.5)))
        pom.rotation_quaternion = q @ wob; pom.keyframe_insert("rotation_quaternion", frame=f)
        key(pom, f, location=Vector((0.45, -0.05, 1.45 + 0.06 * math.sin(f * 0.5))))
    leg(mom, 1, 0, 1, ry=-70, rz=-40)
    # yavru korkudan titrer
    for f in range(1, 26, 2):
        pos(baby, f, 0.4 + 0.012 * (-1) ** f, 0.0)
    pos(baby, 27, 0.4, 0.0)
    lids(baby, 1, LID_WIDE); mouth(baby, 1, "o")
    body_scale(baby, 1, 1, 1, 0.94)
    idle(baby, 1, N, amp=1.6, breath=False)
    idle(mom, 1, N)
    mouth(mom, 1, "grin"); head(mom, 1, 0, 0, 0); head(mom, 30, -5, 0, 14)
    blink(mom, 36)
    # çakılma: yavru durumu anlar, bıkkın bakış
    lids(baby, 30, LID_WIDE); lids(baby, 34, LID_HALF); mouth(baby, 33, "frown")
    body_scale(baby, 28, 1, 1, 0.94); body_scale(baby, 34, 1, 1, 1.0)
    C(1, (0.42, -1.35, 0.55), (0.4, -0.35, 0.56), 55, 1.2)
    C(19, (0.42, -1.45, 0.56), (0.4, -0.35, 0.56), 55, 1.2)
    C(26, (-0.1, -5.4, 1.15), (-0.2, 0.2, 0.95), 32, 0.7)
    C(N, (-0.1, -5.0, 1.1), (-0.2, 0.2, 0.95), 32, 0.7)

elif SHOT == "s2":
    # Anne gösteri yapar: yavru ponponu atar, anne yana yuvarlanır, poz + göz kırpma
    candles = sets.build_yuva(); sets.animate_candles(candles, 1, N)
    mom = mom_at(-0.3, 0.5, 10); baby = baby_at(1.7, 0.3, -35)
    start(mom, -0.3, 0.5); start(baby, 1.7, 0.3)
    pom = sets.training_slipper((1.5, 0.0, 1.0), stick_len=1.0)
    key(pom, 1, location=Vector((1.5, 0.0, 1.0)), rotation_euler=Vector((0, R(40), 0)))
    key(pom, 12, location=Vector((1.55, 0.05, 1.15)), rotation_euler=Vector((0, R(70), 0)))
    key(pom, 19, location=Vector((0.6, 0.2, 2.0)), rotation_euler=Vector((0, R(-120), 0)))
    key(pom, 24, location=Vector((-0.3, 0.5, 0.42)), rotation_euler=Vector((0, R(-250), 0)))
    key(pom, 27, location=Vector((-0.25, 0.5, 0.55)), rotation_euler=Vector((0, R(-260), 0)))
    key(pom, 31, location=Vector((-0.2, 0.5, 0.42)), rotation_euler=Vector((0, R(-270), 0)))
    # anne yuvarlanma
    pos(mom, 17, -0.3, 0.5)
    pos(mom, 19, -0.35, 0.5, z=0.05, ry=R(15))
    pos(mom, 25, -0.9, 0.45, z=0.55, ry=R(200))
    pos(mom, 31, -1.45, 0.4, z=0.0, ry=R(360))
    pos(mom, N, -1.45, 0.4, ry=R(360))
    body_scale(mom, 17, 1.05, 1, 0.9); body_scale(mom, 19, 0.95, 1, 1.08)
    body_scale(mom, 31, 1.0, 1, 1.0); body_scale(mom, 33, 1.15, 1, 0.84); body_scale(mom, 38, 1, 1, 1)
    lids(mom, 17, LID_OPEN); lids(mom, 19, LID_CLOSED); lids(mom, 31, LID_CLOSED); lids(mom, 33, LID_OPEN)
    mouth(mom, 19, "o"); mouth(mom, 33, "grin")
    head(mom, 33, 0, 0, 0); head(mom, 40, -8, 0, 16)
    lids(mom, 42, LID_OPEN, side=1); lids(mom, 45, LID_CLOSED, side=1); lids(mom, 54, LID_CLOSED, side=1); lids(mom, 57, LID_OPEN, side=1)
    ant(mom, 30, 10, 0); ant(mom, 36, -12, -8); ant(mom, 44, -5, 0)
    leg(mom, 1, 0, 34); leg(mom, 1, 0, 40, ry=-60, rz=-30); leg(mom, 1, 0, 60, ry=-60, rz=-30)
    idle(mom, 1, 16); idle(mom, 44, N, ants=False)
    # yavru: atma hareketi, sonra hayranlıkla izler
    leg(baby, -1, 0, 1); leg(baby, -1, 0, 10, ry=60); leg(baby, -1, 0, 16, ry=-30); leg(baby, -1, 0, 24)
    lids(baby, 30, LID_WIDE); mouth(baby, 30, "o"); head(baby, 30, -8, 0, -10)
    idle(baby, 1, N, amp=1.6)
    blink(baby, 60, LID_WIDE)
    C(1, (-0.3, -4.9, 0.75), (-0.3, 0.4, 0.8), 35, 0.8)
    C(18, (-0.4, -4.85, 0.75), (-0.45, 0.4, 0.8), 35, 0.8)
    C(34, (-0.8, -4.6, 0.7), (-1.2, 0.4, 0.8), 37, 0.8)
    C(N, (-0.85, -4.3, 0.68), (-1.25, 0.4, 0.82), 38, 0.8)

elif SHOT == "s3a":
    # Yavru yanlış tarafa zıplar -> ponpon kafasına BONK
    candles = sets.build_yuva(); sets.animate_candles(candles, 1, N)
    baby = baby_at(0.0, 0.2, 0); start(baby, 0.0, 0.2)
    pom = sets.training_slipper((-3.0, 0.0, 2.2), stick_len=1.0)
    key(pom, 1, location=Vector((-3.2, 0.0, 2.4)), rotation_euler=Vector((0, R(60), 0)))
    key(pom, 13, location=Vector((-0.05, 0.05, 1.05)), rotation_euler=Vector((0, R(-90), 0)))
    key(pom, 18, location=Vector((-0.9, -0.2, 1.6)), rotation_euler=Vector((0, R(-150), 0)))
    key(pom, 26, location=Vector((-2.2, -0.4, 0.4)), rotation_euler=Vector((0, R(-230), 0)))
    key(pom, N, location=Vector((-2.4, -0.4, 0.42)), rotation_euler=Vector((0, R(-240), 0)))
    lids(baby, 1, LID_WIDE); mouth(baby, 1, "o")
    pos(baby, 5, 0.0, 0.2); body_scale(baby, 5, 1.1, 1, 0.85)
    pos(baby, 11, -0.05, 0.15, z=0.35); body_scale(baby, 9, 0.9, 1, 1.15)
    pos(baby, 13, -0.05, 0.15, z=0.3)
    body_scale(baby, 13, 1.0, 1, 1.0); body_scale(baby, 14, 1.3, 1.1, 0.62)
    pos(baby, 17, -0.05, 0.15, z=0.0)
    body_scale(baby, 18, 0.9, 1, 1.12); body_scale(baby, 21, 1.08, 1, 0.94); body_scale(baby, 24, 1, 1, 1)
    lids(baby, 13, LID_WIDE); lids(baby, 14, LID_CLOSED); lids(baby, 22, LID_CLOSED); lids(baby, 25, LID_HALF)
    mouth(baby, 14, "o"); mouth(baby, 22, "frown")
    head(baby, 14, 15, 0, 0); head(baby, 20, -6, 0, 10); head(baby, 26, 4, 0, -8); head(baby, N, 0, 0, 6)
    ant(baby, 13, 0, 0); ant(baby, 15, 35, 25); ant(baby, 19, -20, -15); ant(baby, 24, 10, 8); ant(baby, N, 0, 0)
    C(1, (0.2, -3.5, 0.75), (0.0, 0.0, 0.65), 40, 0.7)
    C(N, (0.15, -3.3, 0.75), (-0.05, 0.0, 0.65), 40, 0.7)

elif SHOT == "s3b":
    # Yavru yuvarlanır, durmaz, sersemler
    candles = sets.build_yuva(); sets.animate_candles(candles, 1, N)
    baby = baby_at(-1.0, 0.2, 0); start(baby, -1.0, 0.2)
    for i, f in enumerate(range(1, 21, 2)):
        t = i / 10
        pos(baby, f, -1.0 + 1.9 * t, 0.2 - 0.1 * t, z=0.25 * math.sin(math.pi * t), ry=R(-720 * t))
    pos(baby, 21, 0.9, 0.1, ry=R(-720))
    for f in range(21, N + 1, 2):
        u = (f - 21)
        pos(baby, f, 0.9, 0.1, rx=R(4 * math.sin(u * 0.7)), ry=R(-720 + 8 * math.cos(u * 0.7)))
        head(baby, f, 10 * math.sin(u * 0.8), 0, 25 * math.cos(u * 0.8))
    lids(baby, 1, LID_CLOSED); lids(baby, 21, LID_CLOSED); lids(baby, 23, LID_HALF)
    mouth(baby, 1, "o"); mouth(baby, 22, "smile"); mouth(baby, 27, "o")
    idle(baby, 1, N, amp=2.5, breath=False)
    C(1, (-0.4, -3.8, 0.8), (-0.6, 0.1, 0.55), 33, 0.8)
    C(N, (0.5, -3.4, 0.75), (0.85, 0.1, 0.55), 36, 0.8)

elif SHOT == "s3c":
    # Kuşbakışı: yavru sırt üstü düşer, bacak çırpar
    candles = sets.build_yuva(); sets.animate_candles(candles, 1, N)
    baby = baby_at(0.0, 0.3, 0); start(baby, 0.0, 0.3)
    pos(baby, 3, 0.0, 0.3); body_scale(baby, 3, 1.1, 1, 0.85)
    pos(baby, 8, 0.0, 0.3, z=0.55, ry=R(110)); body_scale(baby, 6, 0.9, 1, 1.1)
    pos(baby, 12, 0.05, 0.3, z=0.0, ry=R(180)); body_scale(baby, 12, 1, 1, 1); body_scale(baby, 13, 1.2, 1.1, 0.75)
    body_scale(baby, 16, 1, 1, 1)
    pos(baby, N, 0.05, 0.3, ry=R(180))
    for f in range(13, N + 1, 2):
        for side in (-1, 1):
            for j in range(3):
                ph = (j * 1.3 + (side > 0) * 0.7)
                leg(baby, side, j, f, rx=35 * math.sin(f * 1.1 + ph), ry=20 * side * math.cos(f * 1.3 + ph))
    lids(baby, 1, LID_WIDE); lids(baby, 12, LID_CLOSED)
    for f in range(16, N, 6):
        lids(baby, f, LID_CLOSED); lids(baby, f + 3, LID_HALF)
    mouth(baby, 1, "o"); mouth(baby, 13, "frown")
    for f in range(13, N + 1, 3):
        head(baby, f, 0, 0, 12 * math.sin(f * 0.9))
    ant(baby, 1); ant(baby, 13, 30, 20)
    for f in range(15, N + 1, 3):
        ant(baby, f, 25 + 15 * math.sin(f), 20 * math.cos(f * 1.3))
    C(1, (0.0, -1.1, 2.9), (0.0, 0.3, 0.3), 36, 0.9)
    C(N, (0.0, -1.0, 2.6), (0.02, 0.3, 0.3), 38, 0.9)

elif SHOT == "s4":
    # Yakın plan anne: facepalm + iç çekiş
    candles = sets.build_yuva(); sets.animate_candles(candles, 1, N)
    mom = mom_at(0.0, 0.3, 0); start(mom, 0.0, 0.3)
    mouth(mom, 1, "frown"); lids(mom, 1, LID_HALF)
    leg(mom, 1, 0, 8)
    reach(mom, 1, 0, 13, (0.5, -1.1, 0.9))
    reach(mom, 1, 0, 17, (0.12, -1.18, 0.95))
    reach(mom, 1, 0, N, (0.1, -1.16, 0.9))
    lids(mom, 12, LID_HALF); lids(mom, 15, LID_CLOSED)
    head(mom, 1, 0, 0, 0); head(mom, 10, 0, 0, 0); head(mom, 18, 12, 0, 8); head(mom, 36, 18, 0, 10); head(mom, N, 16, 0, 9)
    ant(mom, 1); ant(mom, 12, 0, 0); ant(mom, 26, 45, 20); ant(mom, N, 50, 25)
    body_scale(mom, 1, 1, 1, 1); body_scale(mom, 20, 1, 1, 1); body_scale(mom, 28, 1.02, 1, 1.09)
    body_scale(mom, 40, 1.0, 1, 0.9); body_scale(mom, N, 1, 1, 0.92)
    C(1, (0.25, -2.7, 0.95), (0.0, -0.35, 0.85), 50, 0.9)
    C(N, (0.2, -2.35, 0.92), (0.0, -0.35, 0.83), 52, 0.9)

elif SHOT == "s5":
    # Mutfak: zemin titrer, dev gölge, yukarı bakarlar
    sets.build_mutfak()
    sun = [o for o in sc.objects if o.type == "LIGHT" and o.data.type == "SUN"][0]
    sun.rotation_euler = (R(12), 0, R(-15)); sun.data.angle = R(14)
    mom = mom_at(0.5, 0.4, 10); baby = baby_at(1.6, 0.1, -15)
    start(mom, 0.5, 0.4); start(baby, 1.6, 0.1)
    sl = sets.big_slipper((1.9, 2.0, 30), R(20)); sl.scale = (0.7, 0.7, 0.7)
    key(sl, 1, location=Vector((2.4, 2.2, 30)))
    key(sl, N, location=Vector((2.3, 2.1, 14)))
    for ch in (mom, baby):
        idle(ch, 1, 28, amp=1.0 if ch is mom else 1.6)
    for f0 in (8, 26):
        shake(f0, 5, 0.05)
        for ch in (mom, baby):
            p = ch["root"].location
            pos(ch, f0 - 1, ch["loc"].x, ch["loc"].y); pos(ch, f0 + 2, ch["loc"].x, ch["loc"].y, z=0.08); pos(ch, f0 + 5, ch["loc"].x, ch["loc"].y)
    for ch in (mom, baby):
        head(ch, 28, 0, 0, 0); head(ch, 34, -28, 0, 0); head(ch, N, -30, 0, 0)
        lids(ch, 28, LID_OPEN); lids(ch, 32, LID_WIDE)
        mouth(ch, 9, "o")
        ant(ch, 28, 0, 0); ant(ch, 33, -25, -15); ant(ch, N, -28, -18)
    C(1, (0.7, -5.6, 0.6), (1.0, 0.3, 0.75), 28, 1.0)
    C(N, (0.75, -4.9, 0.55), (1.0, 0.3, 0.8), 28, 1.0)

elif SHOT == "s6":
    # Terlik düşer — ağır çekimde yavru kusursuz yuvarlanır
    sets.build_mutfak()
    sun = [o for o in sc.objects if o.type == "LIGHT" and o.data.type == "SUN"][0]
    sun.rotation_euler = (R(12), 0, R(-15)); sun.data.angle = R(8)
    mom = mom_at(0.5, 0.4, 10); baby = baby_at(1.6, 0.1, -15)
    start(mom, 0.5, 0.4); start(baby, 1.6, 0.1)
    for ch in (mom, baby):
        head(ch, 1, -30, 0, 0); lids(ch, 1, LID_WIDE); mouth(ch, 1, "o"); ant(ch, 1, -28, -18)
    sl = sets.big_slipper((2.3, 2.1, 14), R(20)); sl.scale = (0.7, 0.7, 0.7)
    key(sl, 1, location=Vector((2.3, 2.1, 14)), rotation_euler=Vector((R(8), R(-6), R(20))))
    key(sl, 10, location=Vector((2.6, 1.8, 5.0)), rotation_euler=Vector((R(5), R(-4), R(20))))
    key(sl, 50, location=Vector((2.6, 1.7, 1.4)), rotation_euler=Vector((R(2), R(-1), R(20))))
    key(sl, 53, location=Vector((2.6, 1.7, 0.0)), rotation_euler=Vector((0, 0, R(20))))
    key(sl, N, location=Vector((2.6, 1.7, 0.0)), rotation_euler=Vector((0, 0, R(20))))
    sl.scale = (0.7, 0.7, 0.7); sl.keyframe_insert("scale", frame=52)
    sl.scale = (0.74, 0.74, 0.62); sl.keyframe_insert("scale", frame=54)
    sl.scale = (0.7, 0.7, 0.7); sl.keyframe_insert("scale", frame=58)
    # yavru ağır çekim yuvarlanma (f12-46)
    pos(baby, 11, 1.6, 0.1, rz=R(-15)); body_scale(baby, 11, 1.12, 1, 0.84)
    for i, f in enumerate(range(13, 47, 2)):
        t = (i + 1) / 17
        pos(baby, f, 1.6 - 2.6 * t, 0.1 - 0.3 * t, z=0.45 * math.sin(math.pi * t), ry=R(360 * t), rz=R(-15 + 15 * t))
    body_scale(baby, 14, 0.92, 1, 1.1); body_scale(baby, 44, 1, 1, 1)
    pos(baby, 47, -1.0, -0.2, rz=R(0), ry=R(360)); body_scale(baby, 47, 1.2, 1, 0.8); body_scale(baby, 51, 1, 1, 1)
    pos(baby, N, -1.0, -0.2, rz=R(0), ry=R(360))
    lids(baby, 12, LID_WIDE); lids(baby, 14, LID_HALF); lids(baby, 47, LID_HALF)
    mouth(baby, 14, "smile"); mouth(baby, 50, "grin")
    head(baby, 12, -30, 0, 0); head(baby, 16, 0, 0, 0); head(baby, 50, 0, 0, 0); head(baby, 58, -12, 0, 12)
    ant(baby, 14, 20, 10); ant(baby, 47, 0, 0); ant(baby, 55, -25, -10); ant(baby, N, -22, -8)
    leg(baby, -1, 0, 50); leg(baby, -1, 0, 56, ry=70, rz=20); leg(baby, -1, 0, N, ry=72, rz=20)
    idle(baby, 56, N, amp=1.6, ants=False)
    # anne kımıldamaz (donmuş), sadece gövde titrer
    for f in range(1, N + 1, 2):
        body_scale(mom, f, 1, 1, 1 + 0.008 * (-1) ** (f // 2))
    sets.dust_puff((1.8, 1.2, 0.1), 53, n=20, spread=2.8)
    shake(53, 8, 0.12)
    for ch in (mom,):
        pos(ch, 52, 0.5, 0.4); pos(ch, 55, 0.5, 0.4, z=0.12); pos(ch, 58, 0.5, 0.4)
    # whip zoom + takip
    C(1, (0.4, -5.2, 0.7), (1.4, 0.4, 1.4), 24, 1.2)
    C(9, (0.6, -4.9, 0.6), (1.5, 0.1, 0.45), 42, 0.8)
    C(30, (0.3, -4.6, 0.6), (0.3, 0.0, 0.5), 40, 0.8)
    C(46, (-0.4, -4.4, 0.55), (-0.9, -0.2, 0.45), 42, 0.8)
    C(56, (-0.3, -4.0, 0.5), (-0.9, -0.2, 0.5), 45, 0.8)
    C(N, (-0.35, -3.6, 0.48), (-0.9, -0.2, 0.52), 48, 0.8)

elif SHOT == "s7":
    # Anne donmuş, terlik bir kıl yanında; yavru gururlu; anne sırt üstü bayılır
    sets.build_mutfak()
    sun = [o for o in sc.objects if o.type == "LIGHT" and o.data.type == "SUN"][0]
    sun.rotation_euler = (R(12), 0, R(-15)); sun.data.angle = R(8)
    mom = mom_at(0.5, 0.4, 0); baby = baby_at(-1.0, -0.2, 55)
    start(mom, 0.5, 0.4); start(baby, -1.0, -0.2)
    sl = sets.big_slipper((2.6, 1.7, 0.0), R(20)); sl.scale = (0.7, 0.7, 0.7)
    lids(mom, 1, LID_WIDE); mouth(mom, 1, "o"); ant(mom, 1, -20, 12)
    head(mom, 1, 0, 0, 0)
    for f in range(1, 40, 2):
        body_scale(mom, f, 1, 1, 1 + 0.006 * (-1) ** (f // 2))
    blink(mom, 30, LID_WIDE)
    # bayılma: geriye devrilir, sırt üstü
    pos(mom, 40, 0.5, 0.4, rz=0.0)
    pos(mom, 44, 0.5, 0.45, z=0.2, rx=R(-60), rz=0.0)
    pos(mom, 49, 0.5, 0.6, z=0.0, rx=R(-180), rz=0.0)
    pos(mom, 52, 0.5, 0.6, z=0.08, rx=R(-176), rz=0.0)
    pos(mom, 55, 0.5, 0.6, z=0.0, rx=R(-180), rz=0.0)
    pos(mom, N, 0.5, 0.6, rx=R(-180), rz=0.0)
    lids(mom, 41, LID_WIDE); lids(mom, 44, LID_CLOSED)
    mouth(mom, 44, "o")
    for side in (-1, 1):
        for j in range(3):
            leg(mom, side, j, 44)
            leg(mom, side, j, 50, ry=-side * 15)
            for f in range(56, N + 1, 6):
                leg(mom, side, j, f, ry=-side * (15 + 6 * ((f // 6 + j) % 2)))
    ant(mom, 40, -20, 12); ant(mom, 50, 30, 30); ant(mom, N, 35, 32)
    # yavru gururlu, sonra kıkırdar
    head(baby, 1, 0, 0, 0); head(baby, 30, -12, 0, -14); mouth(baby, 1, "smile"); mouth(baby, 30, "grin")
    lids(baby, 1, LID_OPEN); lids(baby, 30, LID_HALF)
    idle(baby, 1, 50, amp=1.6)
    for f in range(52, N + 1, 3):
        body_scale(baby, f, 1, 1, 1 + 0.07 * (-1) ** (f // 3))
        head(baby, f, -10 + 6 * (-1) ** (f // 3), 0, -14)
    lids(baby, 54, LID_CLOSED); mouth(baby, 52, "grin")
    C(1, (0.6, -4.3, 0.8), (0.75, -0.1, 0.8), 38, 0.8)
    C(30, (0.75, -3.1, 0.85), (0.8, -0.3, 0.85), 42, 0.8)
    C(42, (0.72, -3.05, 0.85), (0.8, -0.2, 0.8), 42, 0.8)
    C(N, (0.0, -4.4, 0.9), (-0.1, 0.1, 0.5), 38, 0.8)

else:
    raise SystemExit("bilinmeyen çekim")

# ---------------------------------------------------------------- render
r = sc.render
r.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 6
r.use_motion_blur = True
r.motion_blur_shutter = 0.5
r.resolution_x = RES_W
r.resolution_y = RES_W * 16 // 9
r.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
r.image_settings.file_format = "PNG"

if MODE == "still":
    sc.frame_set(STILL_F)
    r.filepath = os.path.join(OUT, "onizleme", f"{SHOT}_{STILL_F:03d}.png")
    bpy.ops.render.render(write_still=True)
else:
    r.filepath = os.path.join(OUT, SHOT, "k_")
    bpy.ops.render.render(animation=True)
print("BITTI", SHOT)
