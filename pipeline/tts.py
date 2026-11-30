"""Generate narration segments.
Usage: python3 -I tts.py <model.onnx> <voices.bin> <outdir> [voice] [speed] [days/dayNN.json]
Without a day file the Day 1 narration below is used."""
import sys, json, os
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

model, voices, outdir = sys.argv[1], sys.argv[2], sys.argv[3]
voice = sys.argv[4] if len(sys.argv) > 4 else "af_heart"
speed = float(sys.argv[5]) if len(sys.argv) > 5 else 1.0
os.makedirs(outdir, exist_ok=True)

SEGMENTS = [
    ("hook", "What's under your floor? Hint: it's not just concrete."),
    ("s1", "First, the soil is leveled and packed tight, so the house doesn't settle unevenly."),
    ("s2", "Next comes a gravel base. It drains water, and gives the slab a firm, even bed."),
    ("s3", "Then, a vapor barrier. A tough plastic sheet that blocks moisture from the ground."),
    ("s4", "Last, about four inches of concrete, with steel to hold cracks tight. The thicker edges carry the walls."),
    ("out1", "Four layers. One solid floor."),
    ("out2", "Follow The Section Cut, for one construction detail a day."),
]

if len(sys.argv) > 6:
    SEGMENTS = [tuple(x) for x in json.load(open(sys.argv[6]))["segments"]]

k = Kokoro(model, voices)
info = {}
for key, text in SEGMENTS:
    samples, sr = k.create(text, voice=voice, speed=speed, lang="en-us")
    samples = np.asarray(samples, dtype=np.float32)
    # trim leading/trailing silence
    idx = np.where(np.abs(samples) > 0.01)[0]
    if len(idx):
        a = max(0, idx[0] - int(0.03 * sr)); b = min(len(samples), idx[-1] + int(0.08 * sr))
        samples = samples[a:b]
    sf.write(os.path.join(outdir, f"{key}.wav"), samples, sr)
    info[key] = {"dur": round(len(samples) / sr, 3), "sr": sr, "text": text}
json.dump(info, open(os.path.join(outdir, "segments.json"), "w"), indent=1)
print(json.dumps({k2: v["dur"] for k2, v in info.items()}))
