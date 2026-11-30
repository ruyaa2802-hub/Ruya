# Builds burned-in (ASS) and sidecar (SRT) Turkish subtitles from Whisper word timings + VO offsets.
import json
OFF = {'l1': .30, 'l2': 5.15, 'l3': 11.85, 'l4': 18.45, 'l5a': 23.45, 'l5b': 25.75}
CH = [
 ('l1', 0, 3, 'Bir kedi size bakıp'),
 ('l1', 4, 6, 'gözlerini yavaşça kapatıyorsa,'),
 ('l1', 7, 10, 'bu bir tesadüf değil.'),
 ('l2', 0, 3, 'Kediler için gözünü dikip'),
 ('l2', 4, 6, 'bakmak bir tehdittir.'),
 ('l2', 7, 8, 'Gözleri kapatmaksa,'),
 ('l2', 9, 11, '"sana güveniyorum" demektir.'),
 ('l3', 0, 4, 'Bilim insanları bunu test etti.'),
 ('l3', 5, 6, 'İnsanlar kedilere'),
 ('l3', 7, 9, 'yavaşça göz kırptığında,'),
 ('l3', 10, 13, 'kediler de karşılık verdi.'),
 ('l4', 0, 3, 'Üstelik kendilerine göz kırpan'),
 ('l4', 4, 8, 'yabancılara bile daha kolay yaklaştılar.'),
 ('l5a', 0, 6, 'Bir dahaki sefere, siz de deneyin…'),
 ('l5b', 0, 2, 'Yavaşça, göz kırpın.'),
]
W = json.load(open('vo/words.json'))
ev = []
for i, (ln, a, b, txt) in enumerate(CH):
    ws = W[ln]
    st = OFF[ln] + ws[a][1] - 0.05
    en = OFF[ln] + ws[b][2] + 0.35
    ev.append([st, en, txt])
for i in range(len(ev) - 1):            # never overlap the next chunk
    ev[i][1] = min(ev[i][1], ev[i+1][0] - 0.02)
ev[-1][1] = min(ev[-1][1], 29.1)        # gone before the blackout ends

def ts_ass(t): h = int(t//3600); m = int(t%3600//60); s = t%60; return f'{h}:{m:02d}:{s:05.2f}'
def ts_srt(t): ms = int(round(t*1000)); return f'{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d},{ms%1000:03d}'

ass = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Inter Medium,68,&H00F2F2F2,&H00F2F2F2,&H00000000,&H96000000,0,0,0,0,100,100,1,0,1,2.8,2.0,2,90,90,410,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
for st, en, txt in ev:
    ass += f'Dialogue: 0,{ts_ass(st)},{ts_ass(en)},Sub,,0,0,0,,{{\\fad(120,120)\\blur0.6}}{txt}\n'
open('altyazi.ass', 'w').write(ass)
open('altyazi.srt', 'w').write(''.join(f'{i+1}\n{ts_srt(s)} --> {ts_srt(e)}\n{t}\n\n' for i, (s, e, t) in enumerate(ev)))
for s, e, t in ev: print(f'{s:6.2f} {e:6.2f}  {t}')
