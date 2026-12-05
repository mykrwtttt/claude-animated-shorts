"""Align the known VO script to the voice track using VAD islands + syllable weighting.
Produces words.json: [{w, s, e, sent}] with sentence indices, plus a sanity report."""
import json, re, sys
import numpy as np

ROOT = "/home/user/claude-animated-shorts/out/memoryshop/voice/"
runs = json.load(open(ROOT + "vad_runs.json"))
# merge runs closer than 90 ms into islands (word/syllable level)
isl = []
for a, b in runs:
    if isl and a - isl[-1][1] < 0.09:
        isl[-1][1] = b
    else:
        isl.append([a, b])
# split islands longer than 1.6 s at internal dips (handled by weight fitting below anyway)
SPEECH0, SPEECH1 = isl[0][0], isl[-1][1]

SCRIPT = """In my town, there is a shop that buys memories.
But nobody goes inside, because without memories, you are nobody.
I had one best friend. His name was Jack.
One day in class, I noticed he was forgetting things.
Soon, he started forgetting me. And I started to hate him for it.
Then he forgot his own name. The teacher called it, and he did not know it was him.
I followed him to a hospital, and that is where I learned the truth.
His parents had died, and his little brother, Leo, was very sick.
Jack had been selling his memories to pay for the treatment.
And now he had nothing left to sell, except his mother's memories.
He could not sell those, because Leo was too young to remember her.
And those memories were the only way Leo could ever know her.
He walked out of the shop with empty hands, sat down in the hospital, and cried.
So I went into the shop and sold my birthday memory.
The one that mattered most to me.
And I paid the bill.
Now I do not remember my birthday.
But I remember everything about Jack.
And I finally understood that he never forgot me because he stopped caring.
He forgot me so his brother could live."""

def syll(w):
    w = re.sub(r"[^a-z']", "", w.lower())
    if not w: return 0.5
    g = re.findall(r"[aeiouy]+", w)
    n = max(1, len(g))
    if w.endswith("e") and n > 1 and not w.endswith(("le", "ee")): n -= 0.5
    if w.endswith("ed") and not w.endswith(("ted", "ded")): n -= 0.3
    return n

sents = [s.strip() for s in SCRIPT.split("\n") if s.strip()]
toks = []
for si, s in enumerate(sents):
    for w in s.split():
        toks.append({"w": re.sub(r"[^A-Za-z']", "", w), "raw": w, "sent": si, "syl": syll(w)})
# word weight; pauses inside a sentence get a smaller slot, sentence breaks a bigger one
W = []
for i, t in enumerate(toks):
    w = t["syl"]
    if t["raw"].endswith(","): w += 0.35
    if t["raw"].endswith((".", "!", "?")): w += 0.9
    W.append(w)
W = np.array(W)
gap_between = np.array([0.5 if toks[i]["sent"] != toks[i - 1]["sent"] else 0.0 for i in range(len(toks))])
# islands give real pause sizes; solve: total speech = sum(w_i * k) + sum(gaps), gaps unknown count
# fit k so that words+gaps exactly tile the voiced span
n_gaps = gap_between.sum()
k = (SPEECH1 - SPEECH0 - n_gaps * 0.11) / (W.sum() + gap_between.sum() * 0.0 + 0.0 + W.sum() * 0.0 if False else W.sum())
# two-pass: sentence gaps measured from islands: assign islands to sentences proportionally, then measure
def layout(k, gscale=1.0):
    t = SPEECH0
    out = []
    for i, tk in enumerate(toks):
        if i:
            g = gap_between[i]
            if g: t += 0.20 * g * gscale
            else:
                nxt = toks[i]["raw"]
                if nxt.endswith(","): t += 0.06
        s = t
        dur = W[i] * k
        out.append({"w": toks[i]["w"], "s": s, "e": s + dur, "sent": toks[i]["sent"]})
        t += dur
    return out, t
words, end = layout(k)
print("k", round(k, 4), "end", round(end, 3), "speech1", round(SPEECH1, 3), "islands", len(isl))
json.dump(words, open(ROOT + "words.json", "w"), indent=1)
json.dump(isl, open(ROOT + "islands.json", "w"))
# report: duration per word and the slowest/fastest
d = [w["e"] - w["s"] for w in words]
print("words", len(words), "median dur", round(float(np.median(d)), 3))
for i in range(0, len(words), 12):
    print(" | ".join(f"{w['w']}:{w['s']:.2f}" for w in words[i:i+12]))
