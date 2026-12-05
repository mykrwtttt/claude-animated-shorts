# Every sound effect of the memory-shop short as a cue list timed to the picture (timeline.py), rendered into one
# stereo stem. Standard mix: each EVENT is placed SFX_DB = -6 dB under the voice's own level; ambience beds are not
# reduced. Distance to the camera adds gain, a low-pass and more hall.
import numpy as np
from dsp import (SR, ns, tt, rng, dbg, lp, hp, bp, place, fades, make_ir, convolve_st,
                 momentary_max, integrated, colored, smooth_noise, modal, pan, phase)
import sfx_gen as G
import timeline as T

N = ns(T.DUR)
SFX_DB = -6.0


# ---------------------------------------------------------------- beat-locked pulse accents
def pulse_drum(r):
    """soft kick: 55 Hz body with a 3 ms click, 180 ms decay (sits under the music, locks the grid)"""
    t = tt(0.22)
    body = np.sin(2 * np.pi * (52 + 40 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.07)
    click = hp(r.standard_normal(len(t)), 2500) * np.exp(-t / 0.003) * 0.22
    return fades(body * 0.85 + click, 0.001, 0.06)


def pulse_tick(r):
    """tiny shaker/hat tick for the off-beats (8ths)"""
    t = tt(0.07)
    y = hp(r.standard_normal(len(t)), 6500) * np.exp(-t / 0.018)
    return fades(y * 0.55, 0.001, 0.03)


def pulse_list(beat=60.0 / 94.0, phase=0.415, t0=0.0, t1=T.DUR):
    """one kick on every beat and a tick on every off-beat, for the whole film"""
    out = []
    k = 0
    while True:
        t = phase + k * beat
        if t > t1:
            break
        if t >= t0:
            out.append(("kick", t))
            if t + beat / 2 < t1:
                out.append(("tick", t + beat / 2))
        k += 1
    return out


class Cue:
    def __init__(self, t, name, desc, gen, naive, kind="event", p=0.0, lpf=None, send=0.12, cut=None):
        self.t, self.name, self.desc, self.gen, self.naive = t, name, desc, gen, naive
        self.kind, self.p, self.lpf, self.send, self.cut = kind, p, lpf, send, cut
        self.applied = naive + (SFX_DB if kind == "event" else PULSE_DB if kind == "pulse" else 0.0)
        self.measured = None


def _beds(mono, dur, gain=1.0):
    """place a mono texture into a silent stereo bed of `dur` seconds (for ambience stacking)"""
    y = np.zeros((2, ns(dur)))
    m = np.asarray(mono, float)
    m = m[: y.shape[1]]
    y[:, : m.shape[0]] = m * gain
    return y


# ---------------------------------------------------------------- own sounds for this film
def bell(r, f0=1180.0, dur=1.6, bright=1.0):
    """small brass shop bell over the door"""
    modes = [(f0, 1.0, 0.55), (f0 * 2.76, 0.5 * bright, 0.34), (f0 * 5.40, 0.3 * bright, 0.2), (f0 * 8.93, 0.15 * bright, 0.1)]
    y = modal(dur, modes, r)
    t = tt(dur)
    y += hp(r.standard_normal(len(t)), 4000) * np.exp(-t / 0.0015) * 0.25
    return y * np.minimum(1, t / 0.002)


def door_creak(r, dur=0.7, lo=180, hi=260):
    return G.creak(dur, r, lo, hi, G.WOOD, [(0, 0), (0.2, 0.8), (0.6, 1), (1, 0)], rough=0.1, noise=0.02)


def card_slide(r):
    """paper card dragged across a counter: soft hiss with a light tooth"""
    d = 0.42
    t = tt(d)
    nz = r.standard_normal(len(t))
    y = bp(nz, 900, 5200, 1) * np.exp(-t / 0.12) * 0.5
    y += np.pad(modal(d, [(2300, 0.2, 0.05), (3700, 0.12, 0.03)], r) * 0.4, (0, len(t) - ns(d)))[: len(t)]
    return fades(y, 0.01, 0.12)


def jar_plink(r):
    """a memory jar set down on glass"""
    modes = [(r.uniform(1500, 2100), 1.0, 0.12), (r.uniform(3600, 4300), 0.4, 0.06)]
    return modal(0.4, modes, r)


def classroom_room(dur, r, level=0.35):
    """low murmur of a class + the odd chair scrape (no words, just body)"""
    n = ns(dur)
    y = np.zeros((2, n))
    for ch in range(2):
        m = bp(colored(n, r, 0.6), 160, 900, 2) * (0.5 + 0.5 * smooth_noise(n, r, 0.4))
        y[ch] = m
    y = y / max(1e-6, np.max(np.abs(y))) * level
    for k in range(int(dur / 0.9)):
        t = r.uniform(0, dur - 0.2)
        G._place_mono(y[0], bp(r.standard_normal(ns(0.12)), 1800, 5200, 1) * np.exp(-tt(0.12) / 0.02) * 0.1, t)
    return y


def chalk(r):
    """chalk ticks on a board"""
    d = 0.35
    t = tt(d)
    y = bp(r.standard_normal(len(t)), 2200, 7000, 1)
    y *= (0.5 + 0.5 * np.sign(np.sin(phase(38 * t)))) * np.exp(-t / 0.18) * 0.35
    return fades(y, 0.01, 0.1)


def clock_tick(r, dur=3.0, rate=1.0):
    n = ns(dur)
    y = np.zeros(n)
    k = 0
    while k * rate < dur - 0.1:
        c = modal(0.09, [(r.uniform(2600, 3200), 0.6, 0.012), (r.uniform(5200, 6000), 0.3, 0.006)], r)
        G._place_mono(y, c * 0.5, k * rate)
        k += 1
    return y


def hospital_bed(r):
    """body settling under a blanket"""
    d = 0.7
    t = tt(d)
    rustle = bp(r.standard_normal(len(t)), 700, 4600, 1) * (np.exp(-t / 0.16) + 0.4 * np.exp(-((t - 0.25) / 0.08) ** 2)) * 0.25
    squeak = modal(0.5, [(720, 0.3, 0.09), (1150, 0.2, 0.06)], r) * 0.16
    squeak = np.pad(squeak, (0, len(rustle) - len(squeak)))[: len(rustle)]
    return fades(rustle + squeak, 0.02, 0.2)


def pulse_tone(r, f=54.0, dur=1.2, beat=1.2):
    """ward monitor: a slow soft beep"""
    t = tt(dur)
    env = np.exp(-((t - 0.06) / 0.03) ** 2)
    return np.sin(phase(f * t)) * env * 0.5


def hall_room(dur, r, level=0.3):
    n = ns(dur)
    y = np.zeros((2, n))
    for ch in range(2):
        y[ch] = lp(colored(n, r, 0.9), 500, 2) * (0.6 + 0.4 * smooth_noise(n, r, 0.25))
    return y / max(1e-6, np.max(np.abs(y))) * level


def furniture_shift(r):
    """someone sitting down on a bench"""
    d = 0.5
    t = tt(d)
    thud = np.exp(-t / 0.04) * np.sin(phase(r.uniform(90, 120) * t)) * 0.6
    wood = modal(d, [(r.uniform(240, 320), 0.5, 0.05), (r.uniform(560, 760), 0.3, 0.03)], r) * 0.5
    wood = np.pad(wood, (0, len(t) - len(wood)))[: len(t)]
    cloth = bp(r.standard_normal(len(t)), 900, 3800, 1) * np.exp(-t / 0.1) * 0.2
    return fades(thud + wood + cloth, 0.003, 0.15)


def cue_list():
    C = []

    def add(t, name, desc, gen, naive, kind="event", p=0.0, lpf=None, send=0.12, cut=None):
        C.append(Cue(t, name, desc, gen, naive, kind, p, lpf, send, cut))

    R = rng(1931)
    rr = lambda: rng(int(R.integers(1 << 30)))

    # ---------------------------------------------------------------- 1 HOOK (0 - 2.63): the square, a shop that buys memories
    add(0.04, "amb_day", "town square air, a far crowd, birds (bed)", lambda: (G.breeze(2.6, rr(), 1.0, 0.2, 900) + _beds(G.bird_chirps(2.6, rr(), 0.4), 2.6, 0.6)), -34.0, kind="bed", send=0.18)
    add(0.55, "footsteps_1", "two people crossing the square, right of frame", lambda: G.stroll_step(rr(), 0.6), -26.0, p=0.35)
    add(1.05, "footsteps_2", "another pair, left", lambda: G.stroll_step(rr(), 0.6), -27.0, p=-0.35)
    add(1.62, "footsteps_3", "a pair further off", lambda: G.stroll_step(rr(), 0.4), -31.0, p=0.1, lpf=2600)
    add(0.25, "shop_bell", "the memory shop's little brass bell, a breath of wind", lambda: bell(rr(), 1180, 1.8), -25.0, p=0.2, send=0.22)

    # ---------------------------------------------------------------- 2 nobody goes inside (2.63 - 6.53)
    add(2.70, "amb_day2", "the square, more people than before (bed)", lambda: (G.breeze(3.9, rr(), 1.0, 0.15, 900) + _beds(G.bird_chirps(3.9, rr(), 0.3), 3.9, 0.5)), -35.0, kind="bed", send=0.18)
    for k, t in enumerate([3.05, 3.62, 4.28, 4.86, 5.44, 5.98]):
        add(t, f"passerby_{k}", "nobody stops at the door", lambda: G.stroll_step(rr(), 0.7), -25.0 + (0.5 if k % 2 else 0), p=0.5 if k % 2 else -0.5)
    add(4.35, "door_handle", "someone almost turns the handle - then doesn't", lambda: G.clink(rr(), 2400, 0.14) * 0.5, -27.0, p=0.45, lpf=3200)
    add(5.55, "shop_bell2", "the shop bell, unanswered", lambda: bell(rr(), 1180, 1.6), -27.0, p=0.2, send=0.22)

    # ---------------------------------------------------------------- 3 the two of them (6.53 - 8.93)
    for k in range(6):
        add(6.60 + k * 0.38, f"walk_pair_{k}", "two friends on the cobbles, in step", lambda: G.stroll_step(rr(), 0.5), -25.0, p=0.25 if k % 2 else -0.25)
    add(7.05, "laugh_soft", "a small laugh between them (breath, no words)", lambda: G.babble(0.7, rr(), 300, 0.9, rate=3.6), -30.0, p=0.2)

    # ---------------------------------------------------------------- 4 classroom (8.93 - 14.0)
    add(8.95, "class_room", "class murmur, chairs (bed)", lambda: classroom_room(5.1, rr(), 0.35), -31.0, kind="bed", send=0.3)
    add(9.05, "chalk", "the teacher's chalk", lambda: chalk(rr()), -26.0, lpf=4200, send=0.3)
    add(10.20, "chairs", "a chair scrapes as he goes blank", lambda: furniture_shift(rr()), -26.0, p=-0.1, send=0.3)
    add(11.35, "chalk_stop", "the chalk stops mid-word", lambda: chalk(rr()) * 0.6, -30.0, lpf=4200, send=0.3)
    add(12.55, "page_turn", "someone turns a page, too loud in the silence", lambda: card_slide(rr()), -29.0, p=0.3, send=0.3)

    # ---------------------------------------------------------------- 5 her face (14.0 - 17.3): almost silent
    add(14.15, "room_tone", "the classroom tone falls away (bed)", lambda: classroom_room(3.2, rr(), 0.16), -36.0, kind="bed", send=0.3)
    add(15.35, "breath_hold", "her breath, held", lambda: bp(rr().standard_normal(ns(0.9)), 400, 1400, 2) * np.hanning(ns(0.9)) * 0.16, -30.0, p=-0.2, send=0.25)

    # ---------------------------------------------------------------- 6 his own name (17.3 - 20.3)
    add(17.40, "chalk_name", "his name, written, then the chalk snaps", lambda: chalk(rr()), -27.0, lpf=4200, send=0.3)
    add(18.45, "chalk_snap", "the chalk snaps in the teacher's hand", lambda: G.wood_crack(rr()) * 0.35, -28.0, p=0.15, send=0.3)
    add(19.10, "heartbeat", "one low heartbeat of the room", lambda: lp(rr().standard_normal(ns(0.6)), 120, 2) * np.exp(-tt(0.6) / 0.09) * 1.8, -28.0)

    # ---------------------------------------------------------------- 7 the corridor (20.3 - 24.0)
    add(20.35, "corridor_bed", "hospital corridor: air, a lift far away (bed)", lambda: hall_room(3.7, rr(), 0.3) + np.vstack([lp(colored(ns(3.7), rr(), 1.2), 300, 2), np.zeros(ns(3.7))]) * 0.18, -34.0, kind="bed", send=0.4)
    for k in range(7):
        add(20.55 + k * 0.52, f"corridor_step_{k}", "her heels on the lino", lambda: G.stroll_step(rr(), 0.4), -27.0, p=-0.1, send=0.34)
    add(22.35, "ward_door", "a ward door, a hinge", lambda: door_creak(rr(), 0.55, 150, 220) * 0.6, -30.0, p=0.3, send=0.34)

    # ---------------------------------------------------------------- 8 the truth in the ward (24.0 - 27.4)
    add(24.10, "ward_bed", "air, a monitor two beds over (bed)", lambda: hall_room(3.2, rr(), 0.22), -35.0, kind="bed", send=0.38)
    for k, t in enumerate([24.4, 25.6, 26.8]):
        add(t, f"monitor_{k}", "ward monitor beep", lambda: pulse_tone(rr(), 54.0, 0.9), -30.0, p=0.35, send=0.3)
    add(24.95, "blanket", "Leo turns in his sleep", lambda: hospital_bed(rr()), -28.0, p=-0.25, send=0.3)
    add(26.10, "iv_drip", "an IV line ticks", lambda: modal(0.3, [(1500, 0.5, 0.04), (2600, 0.25, 0.02)], rr()) * 0.3, -30.0, p=-0.3, send=0.3)
    add(26.95, "iv_drip2", "an IV line ticks", lambda: modal(0.3, [(1500, 0.5, 0.04), (2600, 0.25, 0.02)], rr()) * 0.25, -31.0, p=-0.3, send=0.3)

    # ---------------------------------------------------------------- 9 selling at the counter (27.4 - 30.3)
    add(27.42, "shop_air", "the shop at night: jars hum, one lamp (bed)", lambda: np.vstack([lp(colored(ns(2.9), rr(), 0.8), 700, 2), np.zeros(ns(2.9))]) * 0.12, -33.0, kind="bed", send=0.3)
    add(27.70, "jar_down", "a memory jar set on the counter", lambda: jar_plink(rr()), -27.0, p=-0.15, send=0.22)
    add(28.55, "jar_down2", "and another", lambda: jar_plink(rr()), -28.0, p=-0.2, send=0.22)
    add(29.30, "jar_down3", "and the last", lambda: jar_plink(rr()), -29.0, p=-0.22, send=0.22)
    add(29.85, "coin_ring", "coins, counted out slowly", lambda: G.clink(rr(), 3200, 0.3) * 0.5, -28.0, p=0.25, send=0.2)

    # ---------------------------------------------------------------- 10 Leo and the drawing (30.3 - 34.3)
    add(30.35, "ward_bed2", "the ward, late (bed)", lambda: hall_room(4.0, rr(), 0.2), -36.0, kind="bed", send=0.38)
    add(31.30, "small_breath", "Leo's soft breath", lambda: bp(rr().standard_normal(ns(1.2)), 300, 1100, 2) * np.hanning(ns(1.2)) * 0.12, -32.0, p=-0.4, send=0.3)
    add(32.35, "paper_tape", "the drawing of mum taped to the bed head", lambda: card_slide(rr()) * 0.5, -31.0, p=-0.45, send=0.3)
    add(33.15, "small_breath2", "Leo's breath again", lambda: bp(rr().standard_normal(ns(1.2)), 300, 1100, 2) * np.hanning(ns(1.2)) * 0.1, -33.0, p=-0.4, send=0.3)

    # ---------------------------------------------------------------- 11 the photograph (34.3 - 40.0)
    add(34.35, "shop_air2", "the shop, the lamplight (bed)", lambda: np.vstack([lp(colored(ns(5.7), rr(), 0.8), 700, 2), np.zeros(ns(5.7))]) * 0.12, -34.0, kind="bed", send=0.3)
    add(35.85, "photo_out", "the photograph comes out of his coat", lambda: card_slide(rr()) * 0.7, -29.0, p=-0.35, send=0.24)
    add(37.45, "photo_fingers", "his fingers tighten on the photo", lambda: bp(rr().standard_normal(ns(0.35)), 600, 2600, 1) * np.hanning(ns(0.35)) * 0.4, -31.0, p=-0.35, send=0.2)
    add(39.15, "lamp_hum", "the lamp hums lower", lambda: np.sin(phase(100 * tt(1.4))) * 0.06 * np.hanning(ns(1.4)), -33.0, p=0.2, send=0.3)

    # ---------------------------------------------------------------- 12 empty-handed, night street (40.0 - 43.5)
    add(40.05, "night_bed", "the square at night: wind, one dog far off (bed)", lambda: G.breeze(3.5, rr(), 0.9, 0.25, 720) + np.vstack([np.zeros(ns(3.5)), lp(colored(ns(3.5), rr(), 1.4), 260, 2)]) * 0.14, -34.0, kind="bed", send=0.26)
    add(40.45, "shop_door_out", "the shop door, the bell, he walks out", lambda: door_creak(rr(), 0.75, 170, 240), -27.0, p=0.25, send=0.26)
    add(40.95, "bell_out", "the little bell above him", lambda: bell(rr(), 1180, 1.8), -26.0, p=0.25, send=0.26)
    for k in range(8):
        add(41.05 + k * 0.31, f"night_step_{k}", "his steps on the cobbles, alone", lambda: G.stroll_step(rr(), 0.8), -25.0 + (0.8 if k % 2 else 0), p=0.15, send=0.2)

    # ---------------------------------------------------------------- 13 the bill (43.5 - 45.9)
    add(43.55, "ward_night_bed", "the ward at night (bed)", lambda: hall_room(2.4, rr(), 0.18), -36.0, kind="bed", send=0.38)
    add(43.90, "sheet_paper", "the bill lifted off the nightstand", lambda: card_slide(rr()) * 0.55, -30.0, p=0.3, send=0.3)
    add(44.75, "jack_slide_down", "Jack slides down the wall", lambda: furniture_shift(rr()) * 0.7, -28.0, p=0.35, send=0.3)
    add(45.35, "jack_breath", "the first shaky breath", lambda: bp(rr().standard_normal(ns(0.6)), 350, 1200, 2) * np.hanning(ns(0.6)) * 0.18, -30.0, p=0.3, send=0.3)

    # ---------------------------------------------------------------- 14 she decides (45.9 - 47.8)
    add(45.95, "shop_air3", "the shop, the counter lamp (bed)", lambda: np.vstack([lp(colored(ns(1.9), rr(), 0.8), 700, 2), np.zeros(ns(1.9))]) * 0.12, -34.0, kind="bed", send=0.3)
    add(46.30, "bell_low", "she sets the little brass bell down", lambda: bell(rr(), 900, 1.4) * 0.6, -29.0, p=-0.1, send=0.2)

    # ---------------------------------------------------------------- 15 the birthday memory (47.8 - 50.0)
    add(47.85, "memory_warm", "the memory opens: a warm shimmer (bed)", lambda: np.vstack([bp(colored(ns(2.2), rr(), 0.4), 200, 3600, 1), bp(colored(ns(2.2), rr(), 0.4), 200, 3600, 1)]) * 0.12, -32.0, kind="bed", send=0.4)
    add(48.05, "candle_light", "three candles catch", lambda: np.vstack([hp(rr().standard_normal(ns(0.5)), 2500), hp(rr().standard_normal(ns(0.5)), 2500)]) * np.exp(-tt(0.5) / 0.05) * 0.12, -29.0, send=0.3)
    add(49.05, "memory_chime", "one chime as the memory leaves her", lambda: bell(rr(), 1560, 2.4, 0.7), -27.0, p=-0.15, send=0.4)

    # ---------------------------------------------------------------- 16 she pays (50.0 - 53.0): the lobby
    add(50.05, "lobby_bed", "the lobby, the last light through the window (bed)", lambda: hall_room(3.0, rr(), 0.24) + np.vstack([G.breeze(3.0, rr(), 0.4, 0.2, 500)[0], np.zeros(ns(3.0))]) * 0.10, -35.0, kind="bed", send=0.34)
    add(50.85, "sitting_down", "the two of them sit on the floor", lambda: furniture_shift(rr()) * 0.5, -29.0, send=0.34)
    add(51.65, "sitting_down2", "and the second one", lambda: furniture_shift(rr()) * 0.45, -30.0, p=0.1, send=0.34)

    # ---------------------------------------------------------------- 17 - 18 she remembers (53.0 - 60.73): room tone only
    add(53.05, "lobby_bed2", "the lobby holds its breath (bed)", lambda: hall_room(7.6, rr(), 0.2) + np.vstack([G.breeze(7.6, rr(), 0.35, 0.2, 480)[0], np.zeros(ns(7.6))]) * 0.09, -36.0, kind="bed", send=0.34)
    add(54.15, "soft_laugh", "a small laugh, close to tears", lambda: G.babble(0.8, rr(), 320, 0.95, rate=3.2), -30.0, p=-0.1, send=0.34)
    return C


# the beat pulses are mixed at a fixed low level (they follow the user's music, not the SFX design)
PULSE_DB = -30.0          # momentary, vs the voice's own level
PULSE_SEND = 0.05


def render(v_ref, on_event=None):
    """v_ref = integrated loudness of the voice stem. Returns (stereo stem, cue list with measured levels)."""
    C = cue_list()
    rp = rng(4242)
    for kind, t in pulse_list():
        if kind == "kick":
            C.append(Cue(t, "pulse_kick", "beat pulse (every downbeat)", lambda: pulse_drum(rp), 0.0, kind="pulse", send=PULSE_SEND))
        else:
            C.append(Cue(t, "pulse_tick", "off-beat tick", lambda: pulse_tick(rp), 0.0, kind="pulse", p=0.18, send=0.02))
    out = np.zeros((2, N))
    send = np.zeros(N)
    for c in C:
        g = c.gen()
        x, anchor = g if isinstance(g, tuple) else (g, 0.0)
        x = np.asarray(x, float)
        x = pan(x, c.p) if x.ndim == 1 else x
        if c.cut is not None:
            k = ns(c.cut - (c.t - anchor))
            if 0 < k < x.shape[1]:
                x = fades(x[:, :k], 0.0, 0.02)
        tgt = v_ref + c.applied
        cur = momentary_max(x) if c.kind == "event" else integrated(x)
        if np.isfinite(cur):
            x = x * dbg(tgt - cur)
        if c.lpf:
            x = lp(x, c.lpf, 1)
        c.measured = momentary_max(x) - v_ref if c.kind == "event" else integrated(x) - v_ref
        t0 = c.t - anchor
        place(out, x, t0)
        if on_event:
            on_event(c, x, t0)
        if c.send > 0:
            G._place_mono(send, c.send * x.mean(0), t0)
    hall = make_ir(1.1, 77, pre=0.01, hf=1.6, early=[(0.09, 0.45, -0.5), (0.14, 0.3, 0.6), (0.23, 0.2, -0.2)])
    out += 0.55 * convolve_st(send, hall)
    out = hp(out, 25, 2)
    end = ns(T.DUR - 0.12)
    out[:, end:] *= np.linspace(1, 0, N - end)[None, :] ** 2
    return out, C
