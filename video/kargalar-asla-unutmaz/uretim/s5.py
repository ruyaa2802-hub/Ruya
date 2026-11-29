# Scene 5 composite: rook (keyed from overcast sky) seated on a rainy night street lamp, slow push-in,
# rendered as raw 1080x1920 frames to stdout (or a test PNG with --test).
import cv2, numpy as np, sys, subprocess

W, H, FPS = 1080, 1920, 30
DUR = 6.2
N = int(DUR * FPS)
TEST = '--test' in sys.argv

def reader(path, ss, w, h, fps=FPS):
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', str(ss), '-i', path, '-vf', f'fps={fps},scale={w}:{h}',
                          '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
    while True:
        b = p.stdout.read(w*h*3)
        if len(b) < w*h*3: break
        yield np.frombuffer(b, np.uint8).reshape(h, w, 3)

# Background: rain + lamp clip, 1920x1080 -> we take a vertical slice upscaled.
BG_W, BG_H = 3840, 2160                      # upscale 2x first (lanczos via ffmpeg)
bg = reader('px/4323285.mp4', 3.0, BG_W, BG_H)
# lamp head in 1920x1080 source ~ (1000, 275); arm goes right at y~275
crow = reader('px/3839326.mp4', 5.9, 1920, 1080)

# crop window (in BG 2x coords) for vertical frame, then push-in over time
lamp_x, arm_y = 1920, 1196
CROW_X = 1480
cx0, cy0 = 1650, 1080        # frame center at start
cw0 = 1215; ch0 = 2160      # 9:16 window at start (full height)

def key_crow(fr):
    roi = fr[200:818, 820:1400].astype(np.float32) / 255.0   # crow above the rail
    g = cv2.cvtColor((roi*255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)/255
    # local sky estimate: heavy blur of the frame with dark pixels replaced
    sky = cv2.GaussianBlur(np.where(g > .45, g, .7), (0, 0), 25)
    d = sky - g
    a = np.clip((d - 0.12) / 0.18, 0, 1)
    m = (a > .5).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    # fill holes (beak)
    ff = m.copy(); h, w = m.shape; mk = np.zeros((h+2, w+2), np.uint8)
    cv2.floodFill(ff, mk, (0, 0), 1 + 0)  # mark background reachable from corner
    filled = m.copy()
    inv = ((ff == 0) | (m == 1)).astype(np.uint8)
    # keep biggest component
    n, lab, st, _ = cv2.connectedComponentsWithStats(np.maximum(m, 0))
    if n > 1:
        big = 1 + np.argmax(st[1:, cv2.CC_STAT_AREA]); m = (lab == big).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45)))
    alpha = np.maximum(a, m.astype(np.float32))
    alpha = cv2.GaussianBlur(alpha * m.astype(np.float32) + 0*alpha, (0, 0), 1.6)
    alpha[-6:] = alpha[-6:]  # feet edge stays (lamp arm hides it)
    return roi, alpha

out = sys.stdout.buffer
for i in range(N):
    try: b = next(bg).astype(np.float32)/255; c = next(crow)
    except StopIteration: break
    t = i / FPS
    roi, al = key_crow(c)
    # grade crow for night: darker, cool, warm rim from the lamp (from the left/top)
    # night grade with retained feather detail; warm lamp light from upper right
    cr = np.power(roi, 1.15) * 0.55 + 0.012
    cr[..., 0] *= 1.12; cr[..., 2] *= 0.92
    hh, ww = al.shape
    yy, xx = np.mgrid[0:hh, 0:ww].astype(np.float32)
    lampdir = np.clip((xx/ww)*0.8 + (1 - yy/hh)*0.6 - 0.35, 0, 1)
    cr = cr + (cr*2.2 + 0.03) * lampdir[..., None] * np.array([0.25, 0.55, 1.0])
    edge = np.clip(al - cv2.GaussianBlur(al, (0, 0), 5), 0, 1)
    cr = cr + (edge * lampdir)[..., None] * np.array([0.25, 0.55, 1.0]) * 1.3
    cr = cv2.GaussianBlur(cr, (0, 0), 0.7)
    s = 0.62
    cr = cv2.resize(cr, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    al2 = cv2.resize(al, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    h, w = al2.shape
    px, py = CROW_X - w//2, arm_y - h + 12
    reg = b[py:py+h, px:px+w]
    haze = cv2.GaussianBlur(reg, (0, 0), 20)
    rain = np.clip(reg - cv2.GaussianBlur(reg, (0, 0), 3), 0, 1)
    crm = cr*0.85 + haze*0.15 + rain*1.4
    arm = b[arm_y-8:arm_y+16].copy()
    reg[:] = reg*(1-al2[..., None]) + crm*al2[..., None]
    b[arm_y-8:arm_y+16] = arm  # lamp arm passes in front of the feet
    # rain crossing in front of the crow: re-add bright streak detail of bg on top
    # push-in window
    k = (t / DUR)
    ease = k*k*(3-2*k)
    z = 1.0 + 1.25*ease
    cw, ch = cw0/z, ch0/z
    cx = cx0 + (CROW_X - cx0)*ease
    cy = cy0 + ((arm_y - 170) - cy0)*ease
    x0 = int(np.clip(cx - cw/2, 0, BG_W - cw)); y0 = int(np.clip(cy - ch/2, 0, BG_H - ch))
    frame = cv2.resize(b[y0:y0+int(ch), x0:x0+int(cw)], (W, H), interpolation=cv2.INTER_CUBIC)
    frame = np.clip(frame, 0, 1)
    if TEST:
        (i in (0,45,100,150)) and cv2.imwrite('test/s5_%d.jpg' % i, (frame*255).astype(np.uint8))
        if i >= 0 and i in (0,): pass
        if i > 150: break
        continue
    out.write((frame*255).astype(np.uint8).tobytes())
