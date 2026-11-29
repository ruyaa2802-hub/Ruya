# Crying Fish – vertical short (9:16, 25 s, 1080x1920, 30 fps)

Pastel 2D cartoon short, rendered procedurally with Python (Pillow + NumPy) and ffmpeg, with a synthesized soundtrack.

| Time | Scene |
|---|---|
| 0–7.5 s | A fish on a pink sofa reads its phone ("seen" 💔). Its lips tremble, then WAAAH: tear fountains flood the room like a pool (a rubber duck floats by). |
| 7.5–13.5 s | Pastel cosmos: the 12 zodiac signs float in a line, beam down a giant basket of glowing hearts, and the fish strains to hold it ("too much love?!"). |
| 13.5–19.5 s | City bus in the rain, music-video drama: heavy eyelids, one tear, wind blowing its fins. |
| 19.5–25 s | Ending: the bus stops, the rain clears into a rainbow, the fish hops out hugging the basket, hearts burst, it winks. "the stars got you ♥", iris-out. |

Re-render: `python3 render.py` (writes `crying_fish_short.mp4`, about 1 min on 4 cores).
Single frame: `python3 render.py --still 9.6 frame.png`.
