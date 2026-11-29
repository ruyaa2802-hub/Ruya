# PISCES ♓: "Bir bedende iki okyanus." (9:16, 30 s, 1080x1920)

Fully free, offline-produced 3D animated short: Three.js scene rendered frame by frame in headless Chromium, Turkish voice from the free Piper TTS (tr_TR-dfki), synthesized orchestral music and SFX.

| Time | Scene |
|---|---|
| 0–4.6 s | Hook: a giant glowing ♓ symbol slams in, two fish spiral around the camera, the Pisces spirit swoops in and asks the question. |
| 4.6–11 s | Myth: golden underwater portal; Aphrodite & Eros flee a sea monster and turn into fish that dive into the portal. |
| 11–15.6 s | Personality: dream world, water swirl, glowing intuition; planets, stars and clouds burst from her head. |
| 15.6–21.6 s | Comedy: the full stop in "Tamam." becomes a meteor; she panics and hides behind a tiny jellyfish. |
| 21.6–27 s | Ending: hugs a strange fish in a dream bubble, rainbow explosion, serious look at the camera. |
| 27–30 s | Final card: PISCES ♓ / "Bir bedende iki okyanus." |

## Rebuild
```bash
npm install                      # three + fonts
pip install piper-tts scipy numpy
mkdir -p voices && curl -L -o voices/tr_TR-dfki-medium.onnx https://huggingface.co/rhasspy/piper-voices/resolve/main/tr/tr_TR/dfki/medium/tr_TR-dfki-medium.onnx
curl -L -o voices/tr_TR-dfki-medium.onnx.json https://huggingface.co/rhasspy/piper-voices/resolve/main/tr/tr_TR/dfki/medium/tr_TR-dfki-medium.onnx.json
python3 voice.py                 # dialogue + lip-sync data
node render.js --frames 3        # 900 frames (~8 min on 4 cores)
python3 audio.py                 # music, SFX, ducking mix
ffmpeg -framerate 30 -i build/frames/f_%04d.jpg -i build/soundtrack.wav -c:v libx264 -crf 19 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest pisces_short.mp4
```
Preview single frames: `node render.js --stills 2.5,12 outDir`.

## v3: "PISCES — İki Okyanus" (surrealist art direction, current)
Narration-led (no talking character): colossal fish silhouettes under Snell's window, two fish tethered by a silver cord,
a lone marble doorway onto an above-water sky with water walls and sonar rings, a top-down vertigo spiral staircase
toward an underwater moon, a museum of memories in glass spheres, and a goldfish punchline. Palette: petrol blue,
deep teal, silver, cold white; the goldfish is the only warm accent. Score: `score.py` (writes `build/score_novoice.wav`
and `build/score_vo.wav`). Outputs: `pisces_short_sessiz.mp4` (music + SFX), `pisces_short.mp4` (temporary TTS narration).
