# Turuncu kedi – yağmur hikâyesi (20 sn, 1080x1920)

Çıktı: `cikti/kedi_yagmur_20sn_1080x1920.mp4` (H.264 High, yuv420p, 30 fps, AAC 48 kHz; iPhone uyumlu)

Tamamen ücretsiz ve yerel araçlarla üretildi: Python + numpy + OpenCV + ffmpeg.
Ücretli API veya yapay zekâ video modeli kullanılmadı.

Yeniden üretmek için:
```
pip install numpy opencv-python-headless
python3 audio.py           # cikti/_ses.wav
python3 render.py          # cikti/_video_sessiz.mp4  (--preview: önizleme kareleri)
cd cikti && ffmpeg -i _video_sessiz.mp4 -i _ses.wav -c:v copy -c:a aac -b:a 192k \
  -af loudnorm=I=-16:TP=-1.5 -movflags +faststart -shortest kedi_yagmur_20sn_1080x1920.mp4
```
