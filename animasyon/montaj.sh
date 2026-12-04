#!/bin/bash
# Çekimleri sırayla birleştirir, 1080x1920'ye yükseltir, sesi ekler.
cd "$(dirname "$0")/render"
LIST=terlik/liste.txt; : > $LIST
for s in s1 s2 s3a s3b s3c s4 s5 s6 s7; do
  for f in terlik/$s/k_*.png; do echo "file '../$f'" >> $LIST; echo "duration 0.0416667" >> $LIST; done
done
ffmpeg -y -loglevel error -f concat -safe 0 -i $LIST -i terlik_ses.wav \
  -vf "fps=24,scale=1080:1920:flags=lanczos,unsharp=5:5:0.6,format=yuv420p" \
  -c:v libx264 -preset slow -crf 17 -c:a aac -b:a 192k -shortest -movflags +faststart terlik_sinavi.mp4
echo "hazır: render/terlik_sinavi.mp4"
