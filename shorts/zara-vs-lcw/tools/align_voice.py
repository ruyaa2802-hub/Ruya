"""Use your own recording: transcribe it locally (faster-whisper, free) and
time every script word to it.

    python3 tools/align_voice.py path/to/ses.m4a [--model small]

Writes build/voice.wav and build/timeline.json. Normally run via: ./build.sh kayit.m4a
Read the script in script.json as written; small deviations are fine.
"""
import argparse
# Hugging Face's xet CDN is not reachable from every network; use the plain one.
import os as _os
_os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
from timeline import BUILD, load_script, write_timeline  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("--model", default="small")
    args = ap.parse_args()

    BUILD.mkdir(exist_ok=True)
    wav = BUILD / "voice.wav"
    # Clean-up chain: high-pass rumble, gentle denoise, loudness to -16 LUFS.
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", args.audio, "-ac", "1", "-ar", "44100",
                    "-af", "highpass=f=80,afftdn=nf=-25,loudnorm=I=-16:TP=-1.5:LRA=11",
                    str(wav)], check=True)

    from faster_whisper import WhisperModel
    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    # Decode with ffmpeg ourselves (avoids PyAV version clashes).
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(wav), "-ac", "1", "-ar", "16000",
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    audio = np.frombuffer(raw, dtype=np.float32)
    segments, _ = model.transcribe(audio, language="tr", word_timestamps=True, vad_filter=True,
                                   initial_prompt=" ".join(s["text"] for s in load_script()["segments"]))
    heard = []
    for s in segments:
        for w in s.words or []:
            heard.append((w.word.strip(), w.start, w.end))
    print(f"  duyulan kelime: {len(heard)}")
    write_timeline(wav, heard, f"whisper-{args.model}")


if __name__ == "__main__":
    main()
