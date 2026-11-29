# Builds burned-in (ASS) and sidecar (SRT) Turkish subtitles from Whisper word timings + VO offsets.
import json
OFF = {'l1': .35, 'l2': 5.35, 'l3': 11.6, 'l4': 18.5, 'l5a': 24.5, 'l5b': 27.25}
# chunks as (line, first_word_idx, last_word_idx, text)
CH = [
 ('l1', 0, 3, 'Bir kargaya kötülük yaparsanız,'),
 ('l1', 4, 8, 'sizi yıllar sonra bile tanıyabilir.'),
 ('l2', 0, 3, 'Kargalar insan yüzlerini tanıyabilir'),
 ('l2', 4, 7, 've tehlikeli buldukları kişileri'),
 ('l2', 8, 9, 'yıllarca hatırlayabilir.'),
 ('l3', 0, 2, 'Daha da şaşırtıcısı,'),
 ('l3', 3, 6, 'bu bilgiyi diğer kargalara'),
 ('l3', 7, 8, 'da öğretebilirler.'),
 ('l4', 0, 4, 'Yani bir karganın öğrendiği tehlike,'),
 ('l4', 5, 9, 'bütün bir karga grubuna yayılabilir.'),
 ('l5a', 0, 5, 'Doğada bazıları sizi bir kez tanır…'),
 ('l5b', 0, 3, '…ve sizi asla unutmaz.'),
]
W = json.load(open('el/words.json'))
ev = []
for i, (ln, a, b, txt) in enumerate(CH):
    ws = W[ln]
    st = OFF[ln] + ws[a][1] - 0.05
    en = OFF[ln] + ws[b][2] + 0.35
    ev.append([st, en, txt])
for i in range(len(ev) - 1):            # never overlap the next chunk
    ev[i][1] = min(ev[i][1], ev[i+1][0] - 0.02)
ev[-1][1] = min(ev[-1][1], 28.9)        # gone before the blackout ends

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
