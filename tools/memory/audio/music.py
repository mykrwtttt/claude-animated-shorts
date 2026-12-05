# Original score for "The Memory Shop" - composed for this film, synthesized here (numpy + scipy only).
# E-flat major, 72 bpm: 4/3 s per bar. A memory-box music theme (A) that gets thinner and colder as the boy
# forgets, a low warm bed for the truth, a single golden bloom on the birthday memory, and a quiet resolution.
import numpy as np
from dsp import SR, ns, rng, pan, place, fades, dbg, make_ir, convolve_st, integrated, lp, hp
import instruments as I
import timeline as T

N = ns(T.DUR)
B = 4 / 3.0            # bar (72 bpm)
Q = B / 4.0            # beat
F = I.m2f

# ---- harmony (E-flat major, functional and simple: I - vi - IV - V)
CH = {
    "Eb": dict(root=39, pad=[51, 55, 58, 63], bob=(39, 46), hi=[58, 62, 67]),      # Eb  (Eb3 bass)
    "Cm": dict(root=36, pad=[48, 51, 55, 60], bob=(36, 43), hi=[55, 58, 63]),      # Cm
    "Ab": dict(root=44, pad=[48, 51, 56, 60], bob=(44, 51), hi=[56, 60, 63]),      # Ab
    "Bb": dict(root=46, pad=[50, 53, 58, 62], bob=(46, 53), hi=[58, 62, 65]),      # Bb
    "Gm": dict(root=43, pad=[50, 55, 58, 62], bob=(43, 50), hi=[55, 58, 62]),      # Gm
    "Fm": dict(root=41, pad=[48, 53, 56, 60], bob=(41, 48), hi=[56, 60, 65]),      # Fm
}
# four-bar progressions: (chord, bar-in-progression)
PROG_WARM = ["Eb", "Cm", "Ab", "Bb"]
PROG_SAD = ["Cm", "Ab", "Fm", "Bb"]
PROG_HOPE = ["Ab", "Bb", "Eb", "Eb"]

# theme A: memory-box tune over the four chords (scale degrees as midi in Eb major register 5)
# (bar, beat, length in beats, midi)
A_PHRASE = [
    (0, 0, 1.0, 70), (0, 1, 0.5, 75), (0, 1.5, 0.5, 74), (0, 2, 1.0, 70), (0, 3, 1.0, 67),
    (1, 0, 1.0, 72), (1, 1, 0.5, 75), (1, 1.5, 0.5, 79), (1, 2, 1.5, 75), (1, 3.5, 0.5, 72),
    (2, 0, 1.0, 68), (2, 1, 0.5, 72), (2, 1.5, 0.5, 75), (2, 2, 1.0, 72), (2, 3, 1.0, 68),
    (3, 0, 1.0, 74), (3, 1, 0.5, 72), (3, 1.5, 0.5, 70), (3, 2, 2.0, 67),
]
A_PHRASE2 = [
    (0, 0, 0.5, 70), (0, 0.5, 0.5, 72), (0, 1, 1.0, 75), (0, 2, 1.0, 74), (0, 3, 1.0, 72),
    (1, 0, 1.0, 72), (1, 1, 1.0, 75), (1, 2, 1.0, 79), (1, 3, 1.0, 82),
    (2, 0, 1.0, 80), (2, 1, 0.5, 79), (2, 1.5, 0.5, 75), (2, 2, 1.0, 72), (2, 3, 1.0, 75),
    (3, 0, 1.5, 74), (3, 1.5, 0.5, 70), (3, 2, 1.0, 67), (3, 3, 1.0, 62),
]


class Band:
    def __init__(self):
        self.tr = {}
        self.send = {}

    def track(self, name, send=0.18):
        self.tr[name] = np.zeros((2, N))
        self.send[name] = send

    def add(self, name, x, t, p=0.0, gain=1.0):
        x = np.asarray(x, float) * gain
        x = pan(x, p) if x.ndim == 1 else x
        place(self.tr[name], x, t)


def _r(seed):
    return rng(seed)


def _ratio(x, target, mode="integrated"):
    cur = integrated(x) if mode == "integrated" else np.max(np.abs(x))
    return 1.0 if not np.isfinite(cur) or cur <= 0 else dbg(target - cur)


def build(v_ref):
    """v_ref: integrated loudness of the voice (dB), for relative levels of the two short cues."""
    b = Band()
    for name, send in [("musicbox", 0.30), ("pad", 0.30), ("bass", 0.12), ("pluck", 0.22),
                       ("vibes", 0.30), ("glock", 0.26), ("triangle", 0.22), ("drone", 0.34),
                       ("bowed", 0.34), ("brush", 0.10)]:
        b.track(name, send)
    R = rng(7241)

    def prog(t0, bars, chords, marks=None):
        """place chord tones + bass bob for `bars` bars starting at t0"""
        for k in range(bars):
            c = CH[chords[k % len(chords)]]
            tb = t0 + k * B
            for m in c["pad"]:
                b.add("pad", I.pad([F(m)], B * 1.04, 0.30, R, att=0.5, rel=0.7, warm=760, detune=6), tb, 0.0)
            for m in c["hi"]:
                b.add("vibes", I.vibes(F(m), 0.18, R, dur=B * 0.85, damp=0.35, trem_depth=0.18), tb + 0.02, 0.0)
            b.add("bass", I.pluck(F(c["bob"][0]), 0.55, R, dur=B * 0.9, bright=0.25, pos=0.3), tb, 0.0)
            b.add("bass", I.pluck(F(c["bob"][1]), 0.34, R, dur=B * 0.5, bright=0.2, pos=0.3), tb + B / 2, 0.0)

    def tune(t0, phrase, chords, step=0.0, gain=1.0, harp=False):
        for (bar, beat, ln, m) in phrase:
            t = t0 + (bar + step) * B + beat * Q
            if t > T.DUR - 0.2:
                continue
            if harp:
                b.add("pluck", I.pluck(F(m - 12), 0.5 * gain, R, dur=1.1, bright=0.4), t, 0.0)
            b.add("musicbox", I.musicbox(F(m), 0.55 * gain, R, dur=min(2.2, ln * Q + 1.0)), t, 0.0)
        # a soft doubling echo, one bar later and quieter
        for (bar, beat, ln, m) in phrase:
            t = t0 + (bar + step) * B + beat * Q + B
            if t > T.DUR - 0.2:
                continue
            b.add("glock", I.glock(F(m - 12), 0.12 * gain, R, dur=1.4), t, 0.0)

    # ======================================================= 1 HOOK (0 - 2.63): the town, the shop, a small wonder
    prog(0.0, 2, PROG_WARM)
    tune(0.0, A_PHRASE, PROG_WARM, 0.0, 0.9)
    b.add("triangle", I.triangle(0.30, R, dur=2.2), 0.0, 0.0)
    b.add("brush", I.brush(0.22, R, dur=0.9, swish=True), 0.35, 0.0)
    b.add("brush", I.brush(0.18, R, dur=0.9, swish=True), 1.75, 0.0)

    # 2 "nobody goes inside" (2.63 - 6.53): the tune goes on, one chip off it: fewer voices, a colder pad
    prog(2.67, 3, PROG_WARM)
    tune(2.67, A_PHRASE[8:], PROG_WARM, 0.0, 0.75)
    for m in CH["Eb"]["pad"][:2]:
        b.add("drone", I.pad([F(m - 12)], 3.9, 0.30, R, att=1.2, rel=1.2, warm=520, detune=3), 2.67, 0.0)

    # 3 the two of them (6.53 - 8.93): light, two-step joy - pizzicato figuration (they are friends)
    prog(6.53, 2, ["Ab", "Bb"])
    for k in range(8):
        c = CH[["Ab", "Bb"][k // 4]]
        t = 6.53 + k * Q
        b.add("pluck", I.pluck(F(c["hi"][k % 3] + 12), 0.4, R, dur=0.5, bright=0.55), t, 0.0)

    # 4 classroom (8.93 - 14.0): the same tune, but a note missing - memorybox has gaps, pad thins out
    prog(8.93, 4, PROG_WARM)
    gaps = [n for i, n in enumerate(A_PHRASE) if i % 3 != 1]
    tune(8.93, gaps, PROG_WARM, 0.0, 0.62)
    for k in range(4):
        b.add("brush", I.brush(0.14, R, dur=1.1, swish=True), 8.93 + k * B * 1.0 + 0.3, 0.0)

    # 5 her face (14.0 - 17.3): a held minor second high up, the tune stops - she is being forgotten
    for m in [87, 88]:
        b.add("glock", I.glock(F(m), 0.20, R, dur=3.0), 14.0, 0.0)
    prog(14.0, 2, ["Cm", "Fm"])
    b.add("bowed", I.pad([F(60), F(63)], 3.2, 0.30, R, att=0.9, rel=1.4, warm=900, detune=4), 14.0, 0.0)

    # 6 his own name (17.3 - 20.3): a single low toll - he does not know it is him
    b.add("bass", I.pluck(F(27), 0.8, R, dur=2.6, bright=0.15, pos=0.35), 17.33, 0.0)
    b.add("glock", I.glock(F(63), 0.16, R, dur=2.8), 17.33, 0.0)
    prog(17.33, 2, ["Cm", "Bb"])

    # 7 the corridor (20.3 - 24.0): cold, wide, no time - breathe
    b.add("drone", I.pad([F(36), F(43)], 3.8, 0.32, R, att=1.0, rel=1.0, warm=420, detune=3), 20.3, 0.0)
    for k in range(4):
        b.add("vibes", I.vibes(F([63, 67, 70, 63][k]), 0.16, R, dur=1.6, damp=0.5), 20.3 + k * 0.92, 0.0)

    # 8 the truth (24.0 - 27.4): warm low strings - the reason underneath everything
    prog(24.03, 2, PROG_SAD)
    b.add("bowed", I.pad([F(48), F(51), F(55)], 3.4, 0.34, R, att=0.7, rel=1.2, warm=1100, detune=5), 24.03, 0.0)

    # 9 the shop, the selling (27.4 - 30.3): a slow clock - he gives pieces away
    for k in range(6):
        b.add("pluck", I.pluck(F(51 if k % 2 else 48), 0.35, R, dur=0.4, bright=0.3), 27.4 + k * 0.5, 0.0)
    prog(27.4, 2, ["Fm", "Cm"])

    # 10 Leo and the drawing (30.3 - 34.3): the mother's presence - theme A fragment, high and fragile
    tune(30.33, A_PHRASE[12:16], PROG_SAD, 0.0, 0.72)
    b.add("bowed", I.pad([F(60), F(65)], 4.0, 0.26, R, att=0.9, rel=1.4, warm=1200, detune=4), 30.33, 0.0)

    # 11 the one memory he cannot sell (34.3 - 40.0): solemn, the photograph - full warm theme, no glitter
    prog(34.33, 4, PROG_HOPE)
    tune(34.33, A_PHRASE2[:16], PROG_HOPE, 0.0, 0.85)

    # 12 empty-handed, night (40.0 - 43.5): the cold street; tune dies, a low bed, footsteps are SFX
    b.add("drone", I.pad([F(34), F(41)], 3.5, 0.30, R, att=1.0, rel=1.0, warm=380, detune=3), 40.03, 0.0)
    for m in [70, 67]:
        b.add("glock", I.glock(F(m), 0.14, R, dur=2.4), 40.03 if m == 70 else 41.9, 0.0)

    # 13 the bill (43.5 - 45.9): one held breath
    b.add("bowed", I.pad([F(53), F(56), F(60)], 2.4, 0.30, R, att=0.6, rel=1.0, warm=900, detune=4), 43.53, 0.0)

    # 14 she decides (45.9 - 47.8): a rising fifth, soft - the choice
    b.add("pluck", I.pluck(F(51), 0.4, R, dur=0.7, bright=0.5), 45.93, 0.0)
    b.add("pluck", I.pluck(F(58), 0.45, R, dur=1.4, bright=0.5), 46.6, 0.0)
    b.add("vibes", I.vibes(F(63), 0.2, R, dur=1.8, damp=0.4), 46.6, 0.0)

    # 15 the birthday memory (47.8 - 50.0): one golden bloom - the candle, the cake, the only warm thing in the film
    b.add("glock", I.glock(F(87), 0.5, R, dur=2.4), 47.8, 0.0)
    prog(47.83, 2, PROG_HOPE)
    for m in CH["Eb"]["hi"]:
        b.add("vibes", I.vibes(F(m), 0.26, R, dur=1.6, damp=0.3), 47.83, 0.0)
    tune(47.83, A_PHRASE2[12:16], PROG_HOPE, 0.0, 0.8)

    # 16 - 18 the lobby (50.0 - 60.73): resolution; theme A comes back whole, then only its last two notes
    prog(50.03, 4, PROG_HOPE)
    tune(50.03, A_PHRASE[:8], PROG_HOPE, 0.0, 0.85)
    prog(55.43, 3, ["Ab", "Bb", "Eb"])
    tune(55.43, A_PHRASE[12:16], ["Ab", "Bb", "Eb", "Eb"], 0.0, 0.72)
    # final chord, ringing to the last frame
    for m in [51, 58, 63, 67, 70]:
        b.add("vibes", I.vibes(F(m), 0.22, R, dur=3.6, damp=None, trem_depth=0.12), 58.4, 0.0)
    b.add("musicbox", I.musicbox(F(75), 0.5, R, dur=3.0), 58.53, 0.0)
    b.add("triangle", I.triangle(0.25, R, dur=2.6), 58.53, 0.0)

    # gentle fade of the whole band at the very end (the last word lands at 60.12)
    end = np.ones(N)
    a0 = ns(59.9)
    end[a0:] = np.linspace(1, 0, N - a0) ** 1.2
    for k in b.tr:
        b.tr[k] *= end[None, :]
    return b


TARGET = {  # balance inside the band, LU relative to the voice when the cue is measured
    "musicbox": +8.0, "glock": +0.0, "pad": +5.0, "bass": +2.0, "pluck": -2.0,
    "vibes": -1.0, "triangle": -8.0, "drone": +1.0, "bowed": +4.0, "brush": -10.0,
}


def render(b, ref=-20.0):
    hall = make_ir(1.9, 17, pre=0.02, hf=1.3)
    room = make_ir(0.8, 18, pre=0.006, hf=1.7, early=[(0.09, 0.4, -0.35), (0.17, 0.3, 0.45)])
    dry = np.zeros((2, N))
    wet_hall = np.zeros((2, N))
    wet_room = np.zeros((2, N))
    levels = {}
    for k, x in b.tr.items():
        if not np.any(x):
            continue
        L = integrated(x)
        g = dbg((ref + TARGET.get(k, 0)) - L)
        levels[k] = (round(L, 1), round(ref + TARGET.get(k, 0), 1))
        x = x * g
        b.tr[k] = x
        dry += x
        if k in ("drone", "bowed"):
            wet_hall += b.send[k] * x
        elif k == "musicbox":
            wet_room += b.send[k] * x
        else:
            wet_hall += b.send[k] * x
    out = dry + 0.85 * convolve_st(wet_hall.mean(0), hall) + 0.8 * convolve_st(wet_room.mean(0), room)
    out = hp(out, 32, 2)
    return out, levels
