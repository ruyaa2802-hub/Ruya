#!/usr/bin/env bash
# Ece – Zara vs LCW Shorts'unu baştan sona üretir.
#
#   ./build.sh                 geçici TTS sesiyle (Edge "Emel")
#   ./build.sh kayit.m4a       senin ses kaydınla (altyazı ve sahneler sesine göre zamanlanır)
set -euo pipefail
cd "$(dirname "$0")"

if [[ $# -ge 1 ]]; then
  echo "1/4 Ses kaydı hizalanıyor: $1"
  python3 tools/align_voice.py "$1"
else
  echo "1/4 Geçici ses üretiliyor (Edge TTS)"
  python3 tools/tts.py
fi
echo "2/4 Efektler ve müzik"
python3 tools/sfx.py
echo "3/4 Görüntü render ediliyor"
node tools/render.js
echo "4/4 Miksaj"
python3 tools/mix.py
