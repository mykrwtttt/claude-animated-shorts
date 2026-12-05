"""Word timings for the Drive VO: VAD islands + DP phrase alignment + syllable weighting."""
import json, re
import numpy as np

ROOT = "/home/user/claude-animated-shorts/out/memoryshop/voice/"
runs = json.load(open(ROOT + "vad_runs.json"))
def islands(gap=0.07):
    out = []
    for a, b in runs:
        if out and a - out[-1][1] < gap: out[-1][1] = b
        else: out.append([a, b])
    return out
isl = islands(0.07)

SCRIPT = open("/home/user/claude-animated-shorts/tools/memory/script.txt").read()
def syll(w):
    w = re.sub(r"[^a-z']", "", w.lower())
    if not w: return 0.5
    g = re.findall(r"[aeiouy]+", w); n = max(1, len(g))
    if w.endswith("e") and n > 1 and not w.endswith(("le","ee")): n -= 0.5
    if w.endswith("ed") and not w.endswith(("ted","ded")): n -= 0.3
    return n
sents = [s.strip() for s in SCRIPT.strip().split("\n") if s.strip()]
toks = []
for si, s in enumerate(sents):
    for w in s.split():
        toks.append({"w": re.sub(r"[^A-Za-z']", "", w), "raw": w, "sent": si, "syl": syll(w)})
wt = []
for t in toks:
    v = t["syl"]
    if t["raw"].endswith(","): v += 0.3
    if t["raw"].endswith((".", "!", "?")): v += 0.7
    wt.append(v)
wt = np.array(wt)
nw, ni = len(toks), len(isl)
durs = np.array([b - a for a, b in isl])
speech = durs.sum()
k0 = speech / wt.sum()          # seconds per weight unit

# DP: assign consecutive words to islands, cost = (island dur - sum of word weights * k)^2, allow 1..12 words/island
INF = 1e18
cost = np.full((ni + 1, nw + 1), INF); cost[0, 0] = 0.0
back = np.zeros((ni + 1, nw + 1), dtype=int)
cw = np.concatenate([[0], np.cumsum(wt)])        # cumulative weight
for i in range(1, ni + 1):
    for j in range(0, nw + 1):
        best = INF; bj = 0
        for p in range(max(0, j - 14), j):         # p = last word index of island i-1... words p..j-1 in island i
            if cost[i - 1, p] >= INF: continue
            w = (cw[j] - cw[p]) * k0
            c = cost[i - 1, p] + (w - durs[i - 1]) ** 2
            if c < best: best = c; bj = p
        cost[i, j] = best; back[i, j] = bj
groups = []
j = nw
for i in range(ni, 0, -1):
    p = back[i, j]; groups.append((p, j)); j = p
groups.reverse()
assert j == 0, j

out = []
for (p, q), (a, b) in zip(groups, isl):
    w = wt[p:q]
    if len(w) == 0: continue
    fr = w / w.sum()
    t = a
    for ci, idx in enumerate(range(p, q)):
        # small pause for commas / sentence ends inside an island
        d = fr[ci] * (b - a)
        out.append({"w": toks[idx]["w"], "s": t, "e": t + d, "sent": toks[idx]["sent"]})
        t += d
for o in out: o["s"] = round(o["s"], 3); o["e"] = round(o["e"], 3)
json.dump(out, open(ROOT + "words.json", "w"), indent=1)
json.dump(isl, open(ROOT + "islands.json", "w"))
print("islands", ni, "words", len(out), "speech", round(speech, 2), "k0", round(k0, 4))
for i in range(0, len(out), 10):
    print(f"{i:3d} " + " ".join(f"{o['w']}:{o['s']:.2f}" for o in out[i:i+10]))
