"""Build the reel timeline from narration segment lengths and mix the voice track.
Usage: python3 -I timeline.py <vo_dir> <timeline.json> <mix.wav>"""
import sys, json, os
import numpy as np
import soundfile as sf

vo, out_json, out_wav = sys.argv[1], sys.argv[2], sys.argv[3]
seg = json.load(open(os.path.join(vo, "segments.json")))
d = {k: v["dur"] for k, v in seg.items()}
sr = seg["hook"]["sr"]

T, A = {}, {}
A["hook"] = 0.30
T["tear0"] = A["hook"] + d["hook"] + 0.15
T["s1"] = T["tear0"] + 0.60
A["s1"] = T["s1"] + 0.20
T["s2"] = A["s1"] + d["s1"] + 0.40
A["s2"] = T["s2"] + 0.20
T["s3"] = A["s2"] + d["s2"] + 0.40
A["s3"] = T["s3"] + 0.20
T["s4"] = A["s3"] + d["s3"] + 0.40
A["s4"] = T["s4"] + 0.20
T["fin"] = A["s4"] + d["s4"] + 0.30
A["out1"] = T["fin"] + 0.65
A["out2"] = A["out1"] + d["out1"] + 0.30
T["cta"] = A["out2"] - 0.05
T["len"] = round(A["out2"] + d["out2"] + 0.9, 2)
T = {k: round(v, 3) for k, v in T.items()}

n = int(T["len"] * sr)
mix = np.zeros(n, dtype=np.float32)
for k, start in A.items():
    x, s = sf.read(os.path.join(vo, f"{k}.wav"), dtype="float32")
    i = int(start * sr)
    mix[i:i + len(x)] += x[: max(0, n - i)]
peak = float(np.max(np.abs(mix)))
sf.write(out_wav, mix, sr)
json.dump({"T": T, "audio": {k: round(v, 3) for k, v in A.items()}, "dur": d}, open(out_json, "w"), indent=1)
print(json.dumps(T), "peak", round(peak, 3))
