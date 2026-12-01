#!/bin/bash
# Final pass: grade + grain + titles on picture; VO / music (ducked) / SFX mix; loudness -14 LUFS.
set -e
cd "$(dirname "$0")"

# ---- audio stem
ffmpeg -v error -y \
 -i music.wav -i sfx.wav \
 -i vo/l1.wav -i vo/l2.wav -i vo/l3.wav -i vo/l4.wav -i vo/l5a.wav -i vo/l5b.wav \
 -filter_complex "
 [2]adelay=300|300[v1];[3]adelay=5150|5150[v2];[4]adelay=11850|11850[v3];[5]adelay=18450|18450[v4];
 [6]adelay=23450|23450[v5];[7]adelay=25750|25750[v6];
 [v1][v2][v3][v4][v5][v6]amix=inputs=6:normalize=0,
   loudnorm=I=-18:TP=-2:LRA=7,aresample=48000,highpass=f=70,equalizer=f=140:t=q:w=1:g=1.5,equalizer=f=3200:t=q:w=1.2:g=1.5,equalizer=f=7500:t=q:w=1:g=-1.5,
   acompressor=threshold=-20dB:ratio=3:attack=8:release=180:makeup=3,
   aecho=0.8:0.5:38|61:0.10|0.06,apad=whole_dur=30,atrim=0:30,asetpts=N/SR/TB,
   pan=stereo|c0=c0|c1=c0,asplit=2[vo][vosc];
 [0]volume=0.55[mus];
 [mus][vosc]sidechaincompress=threshold=0.03:ratio=5:attack=25:release=450:makeup=1[musd];
 [1]volume=0.9[sfx];
 [vo]volume=1.0[vof];
 [vof][musd][sfx]amix=inputs=3:normalize=0,atrim=0:30,alimiter=limit=0.89:level=false[a]" \
 -map "[a]" -ar 48000 mix_raw.wav

L=$(ffmpeg -hide_banner -i mix_raw.wav -af ebur128=framelog=quiet -f null - 2>&1 | awk '/I:/{v=$2} END{print v}')
G=$(python3 -c "print(round(-14.0-($L),2))")
echo "integrated $L LUFS -> gain $G dB"
ffmpeg -v error -y -i mix_raw.wav -af "volume=${G}dB,alimiter=limit=0.84:level=false" -ar 48000 mix.wav

# ---- picture: grade, grain, titles; mux
ffmpeg -v error -y -i pic.mp4 -loop 1 -t 30 -i title1.png -loop 1 -t 30 -i title2.png -i mix.wav \
 -filter_complex "
 [0]format=gbrp,
   curves=master='0/0.015 0.18/0.12 0.5/0.47 0.82/0.84 1/0.95',
   colorbalance=rs=-0.035:gs=0.0:bs=0.05:rm=-0.01:bm=0.015:rh=0.035:gh=0.015:bh=-0.03,
   vignette=angle=PI/4.2:mode=forward,
   unsharp=5:5:0.35,
   noise=c0s=7:c0f=t+u:c1s=3:c1f=t+u:c2s=3:c2f=t+u,
   format=yuv420p[g];
 [1]format=rgba,fade=t=in:st=0.9:d=0.7:alpha=1,fade=t=out:st=4.3:d=0.5:alpha=1[t1];
 [2]format=rgba,fade=t=in:st=27.3:d=0.7:alpha=1,fade=t=out:st=29.0:d=0.4:alpha=1[t2];
 [g][t1]overlay=0:0:format=auto[g1];[g1][t2]overlay=0:0:format=auto,subtitles=altyazi.ass:fontsdir=fontsdir,format=yuv420p[v]" \
 -map "[v]" -map 3:a -t 30 -r 30 -c:v libx264 -preset slow -b:v 12M -maxrate 16M -bufsize 24M -profile:v high -level 4.2 \
 -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart kedi_opucugu.mp4
ffprobe -v error -show_entries format=duration:stream=width,height,codec_name -of compact kedi_opucugu.mp4
