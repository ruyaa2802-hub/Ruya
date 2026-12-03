# 13 s silent vertical clip: stray cat being petted, quote box styled after the reference post.
import cv2, numpy as np, subprocess
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
SRC, SS, DUR = 'px/5668812.mp4', 5.8, 10.3
FX, Z0, Z1 = 0.50, 1.00, 1.00          # static framing, slightly left so the whole cat shows
FONT = '../fonts/package/700Bold/Inter_700Bold.ttf'
LINES = ['küçük bir dokunuş,', 'büyük bir hatırlatma:', 'insan kalmayı unutma.']

# ---- quote box overlay (RGBA)
f = ImageFont.truetype(FONT, 62)
tmp = ImageDraw.Draw(Image.new('L', (W, H)))
lh = 82; tw = max(tmp.textlength(l, font=f) for l in LINES)
bx0, by0 = (W - tw)/2 - 70, 95
bx1, by1 = (W + tw)/2 + 70, by0 + 60 + lh*len(LINES) + 40
txt = Image.new('L', (W, H), 0); d = ImageDraw.Draw(txt)
for i, l in enumerate(LINES):
    lw = d.textlength(l, font=f)
    d.text(((W - lw)/2, by0 + 60 + i*lh), l, font=f, fill=255, anchor='lt')
stroke = txt.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(2.2))
glow = txt.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(10))
frame = Image.new('L', (W, H), 0); fd = ImageDraw.Draw(frame)
fd.rectangle([bx0, by0, bx1, by1], outline=255, width=3)                  # outer line
fd.rectangle([bx0 + 9, by0 + 9, bx1 - 9, by1 - 9], outline=170, width=2)  # inner line (double frame)
fshadow = frame.filter(ImageFilter.GaussianBlur(3))
ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
ov.paste(Image.new('RGBA', (W, H), (0, 0, 0, 255)), (0, 0), fshadow.point(lambda v: int(v*.45)))
ov.paste(Image.new('RGBA', (W, H), (255, 255, 255, 255)), (0, 0), glow.point(lambda v: int(v*.55)))
ov.paste(Image.new('RGBA', (W, H), (250, 248, 244, 255)), (0, 0), frame)
ov.paste(Image.new('RGBA', (W, H), (255, 255, 255, 255)), (0, 0), stroke)
ov.paste(Image.new('RGBA', (W, H), (22, 20, 18, 255)), (0, 0), txt)
ov.save('quote.png')
o = np.asarray(ov).astype(np.float32)/255
oc, oa = o[..., [2, 1, 0]], o[..., 3:4]

# ---- video
rd = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', str(SS), '-t', str(DUR+0.5), '-i', SRC, '-vf', f'fps={FPS}',
                       '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
sw, sh = 4096, 2160
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS),
                        '-i', '-', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', str(DUR), '-shortest',
                        '-c:v', 'libx264', '-preset', 'slow', '-b:v', '10M', '-maxrate', '14M', '-bufsize', '20M',
                        '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart',
                        'sokak_kedisi_dokunus.mp4'], stdin=subprocess.PIPE)
N = int(DUR*FPS)
for i in range(N):
    b = rd.stdout.read(sw*sh*3)
    if len(b) < sw*sh*3: break
    img = np.frombuffer(b, np.uint8).reshape(sh, sw, 3)
    k = i/(N-1); k = k*k*(3-2*k)
    z = Z0 + (Z1-Z0)*k
    s = (H/sh)*z; cw, ch = W/s, H/s
    cx = np.clip(FX*sw, cw/2, sw-cw/2); cy = 0.5*sh
    M = np.float32([[s, 0, W/2 - s*cx], [0, s, H/2 - s*cy]])
    fr = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_AREA).astype(np.float32)/255
    a = min(1.0, i/(0.5*FPS))                      # quote fades in over 0.5 s
    fr = fr*(1-oa*a) + oc*oa*a
    if i > N - 0.4*FPS: fr *= max(0.0, (N-i)/(0.4*FPS))   # short fade to black at the end
    enc.stdin.write((np.clip(fr, 0, 1)*255).astype(np.uint8).tobytes())
enc.stdin.close(); enc.wait(); print('ok')
