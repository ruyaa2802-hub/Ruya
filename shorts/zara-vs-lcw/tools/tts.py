"""Temporary voice: free Microsoft Edge TTS (tr-TR-EmelNeural).

Writes build/voice.wav and build/timeline.json. Replace later with your own
recording via tools/align_voice.py.
"""
import asyncio
import re
import os
import subprocess
import sys

# The session proxy re-signs TLS; edge-tts pins certifi, so point it at the proxy CA.
_ca = os.environ.get("TTS_CA_BUNDLE", "/root/.ccr/ca-bundle.crt")
if os.path.exists(_ca):
    import certifi
    certifi.where = lambda: _ca

import edge_tts  # noqa: E402
import numpy as np  # noqa: E402

sys.path.insert(0, os.path.dirname(__file__))
from timeline import BUILD, load_script, write_timeline  # noqa: E402

SR = 44100
GAP = {"hook": 0.25, "intro": 0.25, "zara": 0.25, "lcw": 0.30, "fis": 0.30, "twist": 0.25}
SENT_GAP = 0.16  # pause between sentences inside a segment


async def speak(text, voice, rate, mp3_path):
    c = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    words = []
    with open(mp3_path, "wb") as f:
        async for ch in c.stream():
            if ch["type"] == "audio":
                f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                s = ch["offset"] / 1e7
                words.append((ch["text"], s, s + ch["duration"] / 1e7))
    return words


def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR),
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def main():
    script = load_script()
    BUILD.mkdir(exist_ok=True)
    tmp = BUILD / "tts"
    tmp.mkdir(exist_ok=True)
    pieces, heard, t = [np.zeros(int(0.25 * SR), np.float32)], [], 0.25
    for seg in script["segments"]:
        # One TTS call per sentence, so we control the pauses (Edge pauses ~1.4 s).
        sentences = [x for x in re.split(r"(?<=[.?!:])\s+", seg["text"]) if x.strip()]
        seg_len = 0.0
        nwords = 0
        for k, sent in enumerate(sentences):
            mp3 = tmp / f"{seg['id']}_{k}.mp3"
            words = asyncio.run(speak(sent, script["voice"], script["rate"], mp3))
            audio = decode(mp3)
            nz = np.nonzero(np.abs(audio) > 0.01)[0]
            head = max(0, nz[0] - int(0.03 * SR)) if len(nz) else 0
            tail = nz[-1] + int(0.06 * SR) if len(nz) else len(audio)
            audio = audio[head:tail]
            off = t - head / SR
            heard += [(w, s + off, e + off) for w, s, e in words]
            pieces.append(audio)
            t += len(audio) / SR
            seg_len += len(audio) / SR
            nwords += len(words)
            if k < len(sentences) - 1:
                pieces.append(np.zeros(int(SENT_GAP * SR), np.float32))
                t += SENT_GAP
        gap = GAP.get(seg["id"], 0.3)
        pieces.append(np.zeros(int(gap * SR), np.float32))
        t += gap
        print(f"  {seg['id']}: {seg_len:.2f}s, {nwords} kelime")
    voice = np.concatenate(pieces)
    out = BUILD / "voice.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1",
                    "-i", "-", str(out)], input=voice.tobytes(), check=True)
    write_timeline(out, heard, "edge-tts")


if __name__ == "__main__":
    main()
