# "Perceptual chronometer" shot: macro of a wrist-worn LED display whose digits change every frame
# (too fast to read), with bloom, shallow depth of field, handheld drift and a slow push-in.
# Usage: python3 digits.py <seconds> <out.mp4> [blur_ramp]   (blur_ramp=1 -> digits smear toward the end)
import numpy as np, cv2, subprocess, sys
W, H, FPS = 1080, 1920, 30
DUR = float(sys.argv[1]); OUT = sys.argv[2]; RAMP = len(sys.argv) > 3 and sys.argv[3] == '1'
N = int(DUR*FPS); rng = np.random.default_rng(5)

SEG = {0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcdfg'}
def draw_digit(img, d, x, y, w, h, t, col, on=True):
    th = int(w*0.18); g = 6
    segs = {'a':((x+g,y),(x+w-g,y)), 'b':((x+w,y+g),(x+w,y+h//2-g)), 'c':((x+w,y+h//2+g),(x+w,y+h-g)),
            'd':((x+g,y+h),(x+w-g,y+h)), 'e':((x,y+h//2+g),(x,y+h-g)), 'f':((x,y+g),(x,y+h//2-g)),
            'g':((x+g,y+h//2),(x+w-g,y+h//2))}
    for s, (p, q) in segs.items():
        lit = s in SEG[d]
        c = col if lit else tuple(int(v*0.07) for v in col)   # ghost segments, like a real LED
        cv2.line(img, (int(p[0]), int(p[1])), (int(q[0]), int(q[1])), c, th, cv2.LINE_AA)

p = subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
                      '-c:v','libx264','-crf','12','-pix_fmt','yuv420p',OUT], stdin=subprocess.PIPE)
for i in range(N):
    k = i/max(1, N-1)
    img = np.zeros((H, W, 3), np.uint8)
    # device body: dark matte housing with a faint glass reflection
    cv2.rectangle(img, (90, 640), (990, 1280), (18, 16, 15), -1, cv2.LINE_AA)
    cv2.rectangle(img, (130, 700), (950, 1220), (8, 8, 9), -1, cv2.LINE_AA)
    seg = np.zeros((H, W, 3), np.uint8)
    digits = rng.integers(0, 10, 4)
    if i % 2: col = (40, 40, 255)          # alternate frames are the "negative" image in the original device
    else: col = (60, 70, 255)
    xs = [175, 375, 585, 785]
    for d, x in zip(digits, xs):
        draw_digit(seg, int(d), x, 790, 120, 330, i, col)
    sf = seg.astype(np.float32)/255
    glow = cv2.GaussianBlur(sf, (0, 0), 18)*1.6 + cv2.GaussianBlur(sf, (0, 0), 60)*1.2
    f = img.astype(np.float32)/255 + sf + glow
    # glass reflection streak
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    streak = np.exp(-((xx - (300 + 500*k) + (yy-640)*0.6)/40)**2) * ((yy > 700) & (yy < 1220) & (xx > 130) & (xx < 950))
    f += streak[..., None]*0.06
    # handheld drift + slow push-in
    s = 1.0 + 0.18*k
    dx = 6*np.sin(i*0.21) + 3*np.sin(i*0.53); dy = 5*np.cos(i*0.17)
    M = cv2.getRotationMatrix2D((W/2, H/2), 0.4*np.sin(i*0.09), s); M[0, 2] += dx; M[1, 2] += dy
    f = cv2.warpAffine(f, M, (W, H), borderMode=cv2.BORDER_CONSTANT)
    # depth of field: sharp band around the display, softer outside; smear toward the end if requested
    sharp_sigma = 0.6 + (5.0*k**2 if RAMP else 0)
    f = cv2.GaussianBlur(f, (0, 0), sharp_sigma)
    vig = np.clip(1.25 - ((xx-W/2)**2/(W*0.75)**2 + (yy-H/2)**2/(H*0.5)**2), 0, 1)
    f = f*vig[..., None]
    f += rng.normal(0, 0.012, f.shape).astype(np.float32)
    p.stdin.write((np.clip(f, 0, 1)*255).astype(np.uint8).tobytes())
p.stdin.close(); p.wait(); print('ok', OUT)
