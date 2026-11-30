"""Build the reel timeline from narration segment lengths and mix the voice track.
Usage: python3 -I timeline.py <vo_dir> <timeline.json> <mix.wav> [days/dayNN.json]
Steps are the segments named s1, s2, ... in order. A day file may override the pauses under "gaps"."""
import sys, json, os, re
import numpy as np
import soundfile as sf

vo, out_json, out_wav = sys.argv[1], sys.argv[2], sys.argv[3]
seg = json.load(open(os.path.join(vo, "segments.json")))
d = {k: v["dur"] for k, v in seg.items()}
sr = seg["hook"]["sr"]
steps = sorted((k for k in d if re.fullmatch(r"s\d+", k)), key=lambda k: int(k[1:]))

# pauses in seconds (Day 1 values)
gp = {"lead": 0.30, "hook_tail": 0.15, "tear": 0.60, "vo": 0.20, "step": 0.40, "fin": 0.30, "out1": 0.65, "out2": 0.30, "tail": 0.90}
if len(sys.argv) > 4:
    gp.update(json.load(open(sys.argv[4])).get("gaps", {}))

T, A = {}, {}
A["hook"] = gp["lead"]
T["tear0"] = A["hook"] + d["hook"] + gp["hook_tail"]
T[steps[0]] = T["tear0"] + gp["tear"]
for i, s in enumerate(steps):
    A[s] = T[s] + gp["vo"]
    end = A[s] + d[s]
    if i + 1 < len(steps):
        T[steps[i + 1]] = end + gp["step"]
    else:
        T["fin"] = end + gp["fin"]
A["out1"] = T["fin"] + gp["out1"]
A["out2"] = A["out1"] + d["out1"] + gp["out2"]
T["cta"] = A["out2"] - 0.05
T["len"] = round(A["out2"] + d["out2"] + gp["tail"], 2)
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
