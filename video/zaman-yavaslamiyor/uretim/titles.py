from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H = 1080, 1920
FONT = 'fonts/package/600SemiBold/Cinzel_600SemiBold.ttf'

def title(text, y, size, name, track=0.16, line=True):
    f = ImageFont.truetype(FONT, size)
    widths = [f.getlength(c) for c in text]
    sp = size * track
    total = sum(widths) + sp * (len(text) - 1)
    while total > W - 140:                       # keep inside 70px side margins
        size -= 2; f = ImageFont.truetype(FONT, size); widths = [f.getlength(c) for c in text]
        sp = size * track; total = sum(widths) + sp * (len(text) - 1)
    txt = Image.new('L', (W, H), 0); d = ImageDraw.Draw(txt)
    x = (W - total) / 2
    for c, w in zip(text, widths):
        d.text((x, y), c, font=f, fill=255, anchor='ls'); x += w + sp
    if line:
        ly = y + int(size * 0.55)
        d.line([(W/2 - 60, ly), (W/2 + 60, ly)], fill=150, width=2)
    glow = txt.filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * 0.55))
    shadow = txt.filter(ImageFilter.GaussianBlur(6))
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.paste(Image.new('RGBA', (W, H), (0, 0, 0, 255)), (0, 0), shadow.point(lambda v: int(v * 0.8)))
    out.paste(Image.new('RGBA', (W, H), (235, 228, 214, 255)), (0, 0), glow.point(lambda v: int(v * 0.35)))
    out.paste(Image.new('RGBA', (W, H), (240, 236, 228, 255)), (0, 0), txt)
    out.save(name)

title('ZAMAN YAVAŞLAR MI?', 1290, 80, 'title1.png')
title('BEYNİN SANA YALAN SÖYLÜYOR.', 1290, 74, 'title2.png')
print('ok')
