"""Shared helpers: script tokens, word alignment and timeline.json output.

timeline.json is what the scene page reads. It holds every script word with
its start/end time in the voice track, the segment windows, and a mouth
amplitude curve (30 fps) for Ece's lip movement.
"""
import difflib
import json
import re
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
FPS = 30


def load_script():
    return json.loads((ROOT / "script.json").read_text(encoding="utf-8"))


def script_tokens(script):
    """Words as they appear on screen, each tagged with its segment."""
    out = []
    for si, seg in enumerate(script["segments"]):
        for w in seg["text"].split():
            out.append({"seg": si, "text": w})
    return out


_TR = str.maketrans({"İ": "i", "I": "ı", "Â": "a", "â": "a", "Î": "i", "î": "i"})


def norm(word):
    w = word.translate(_TR).lower()
    w = w.replace("’", "'")
    return re.sub(r"[^0-9a-zçğıöşü]", "", w)


def align(tokens, heard):
    """Give each script token a time from recognised words.

    heard: list of (text, start, end). Matching is by normalised spelling;
    tokens with no match are spread between their matched neighbours by
    length, so numbers spoken as words still get sensible times.
    """
    a = [norm(t["text"]) for t in tokens]
    b = [norm(h[0]) for h in heard]
    times = [None] * len(tokens)
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    for blk in sm.get_matching_blocks():
        for k in range(blk.size):
            h = heard[blk.b + k]
            times[blk.a + k] = (h[1], h[2])
    # Fuzzy pass for near-misses (e.g. apostrophe forms split differently).
    for i, t in enumerate(times):
        if t is None:
            best, bj = 0.0, None
            lo = 0
            for j in range(i - 1, -1, -1):
                if times[j]:
                    lo = times[j][1]
                    break
            for j, h in enumerate(heard):
                if h[1] + 0.01 < lo:
                    continue
                r = difflib.SequenceMatcher(a=a[i], b=b[j]).ratio()
                if r > best:
                    best, bj = r, j
                if h[1] > lo + 3:
                    break
            if bj is not None and best >= 0.75:
                times[i] = (heard[bj][1], heard[bj][2])
    total_end = heard[-1][2] if heard else 1.0
    # Interpolate gaps.
    i = 0
    n = len(tokens)
    while i < n:
        if times[i] is not None:
            i += 1
            continue
        j = i
        while j < n and times[j] is None:
            j += 1
        start = times[i - 1][1] if i > 0 else 0.0
        end = times[j][0] if j < n else total_end
        lens = [max(1, len(a[k])) for k in range(i, j)]
        span = max(end - start, 0.05 * (j - i))
        acc = start
        for k, L in zip(range(i, j), lens):
            d = span * L / sum(lens)
            times[k] = (acc, acc + d)
            acc += d
        i = j
    # Keep times monotonic.
    last = 0.0
    for k in range(n):
        s, e = times[k]
        s = max(s, last)
        e = max(e, s + 0.08)
        times[k] = (s, e)
        last = s
    return times


def amplitude(wav_path, duration):
    """Mouth-open curve 0..1 at FPS from the voice track."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(wav_path), "-ac", "1", "-ar", "16000",
         "-f", "s16le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768
    hop = 16000 // FPS
    frames = int(np.ceil(duration * FPS)) + 1
    x = np.concatenate([x, np.zeros(max(0, frames * hop - len(x)), np.float32)])
    rms = np.array([np.sqrt(np.mean(x[i * hop:(i + 1) * hop] ** 2) + 1e-9)
                    for i in range(frames)])
    ref = np.percentile(rms[rms > 1e-3], 95) if np.any(rms > 1e-3) else 1
    env = np.clip(rms / ref, 0, 1)
    env[env < 0.12] = 0
    return [round(float(v), 3) for v in env]


def probe_duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", str(path)], capture_output=True, text=True,
                         check=True).stdout
    return float(out.strip())


def write_timeline(voice_path, heard, source):
    script = load_script()
    tokens = script_tokens(script)
    times = align(tokens, heard)
    for t, (s, e) in zip(tokens, times):
        t["start"], t["end"] = round(s, 3), round(e, 3)
    duration = probe_duration(voice_path)
    segs = []
    for si, seg in enumerate(script["segments"]):
        ts = [t for t in tokens if t["seg"] == si]
        segs.append({"id": seg["id"], "start": ts[0]["start"], "end": ts[-1]["end"]})
    video_len = round(max(duration, segs[-1]["end"]) + 1.6, 2)
    tl = {
        "source": source,
        "voice": str(Path(voice_path).name),
        "duration": video_len,
        "fps": FPS,
        "segments": segs,
        "tokens": tokens,
        "amp": amplitude(voice_path, video_len),
    }
    BUILD.mkdir(exist_ok=True)
    (BUILD / "timeline.json").write_text(json.dumps(tl, ensure_ascii=False, indent=1),
                                        encoding="utf-8")
    matched = sum(1 for t in tokens if t["end"] > t["start"])
    print(f"timeline.json: {len(tokens)} kelime, {len(segs)} bölüm, video {video_len}s "
          f"({matched} kelime zamanlandı)")
    return tl
