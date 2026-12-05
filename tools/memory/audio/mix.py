# Final mix of "The Memory Shop": the Drive voiceover (gain only, never processed) + this film's original score
# (ducked under speech, per-section level relative to the voice) + synthesized SFX stem. Master to -15 LUFS
# integrated, own look-ahead limiter for <= -1.2 dBTP, 60.733 s / 48 kHz / stereo / 24-bit, plus stems and a cue sheet.
import os
import sys
import time
import json
import subprocess
import numpy as np
from scipy import signal
from dsp import (SR, ns, st, dbg, read_wav, write_wav, integrated, momentary, momentary_max, short_term, lra,
                 true_peak, fades)
import timeline as T
import music
import sfx

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)                      # tools/memory
REPO = os.path.dirname(os.path.dirname(ROOT))     # repo root
OUTDIR = os.path.join(REPO, "out/memoryshop/audio")
VOICE = os.path.join(REPO, "out/memoryshop/voice/voice.wav")
N = ns(T.DUR)
TARGET_LUFS = -15.0
CEIL_DBTP = -1.2
DUCK_DB = -3.0
# USER 2026-12-05: use the uploaded track as the constant background bed, voice clearly on top of it, and push the
# ambience beds + SFX way down ("background effect and sounds are way loud compared to the voice over").
MUSIC_BED = -13.5
SFX_DB_TRIM = -17.0                               # extra trim on the whole SFX stem (cues and beds both)                                 # user music bed ~13.5 LU under the voice (voice sits on top)
SFX_DB = -15.0                                    # every SFX event 15 dB under the voice (was -6)
AMB_BED_DB = -14.0                                # ambience beds get an extra -14 dB on top of their design level
XFADE = {3: 6, 4: 8, 7: 8, 8: 8, 9: 8, 12: 8, 13: 6, 16: 8}
USER_MUSIC = os.path.join(REPO, "out/memoryshop/audio/user_music.wav")
USER_BPM = 94.0
USER_BEAT = 60.0 / USER_BPM
USER_PHASE = 0.415                                # measured downbeat of the uploaded track
MUSIC_START = 2 * USER_BEAT                       # cut in on a downbeat, half a bar after the first word


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


# ---------------------------------------------------------------- voice
def load_voice():
    x, sr = read_wav(VOICE)
    assert sr == SR, sr
    if x.shape[0] == 1:
        x = st(x[0])
    n = min(N, x.shape[1])
    y = np.zeros((2, N))
    y[:, :n] = x[:, :n]
    # the take ends at 60.43 s; a 25 ms ease-out keeps the cut inaudible
    a = ns(60.43)
    y[:, a:] *= np.linspace(1, 0, N - a)[None, :]
    return y


def user_bed():
    """The user's uploaded track as the constant bed: cut on a downbeat, looped across the film with a
    1-bar crossfade so the groove never breaks, then an equal-power outro fade into the last line."""
    x, sr = read_wav(USER_MUSIC)
    if sr != SR:
        import scipy.signal as ss
        x = ss.resample_poly(x, SR, sr, axis=1)
    if x.shape[0] == 1:
        x = st(x[0])
    # align: the source's first downbeat sits at USER_PHASE. Cut in at the first downbeat at/after MUSIC_START
    # (keeps the track's own phase = the video's 94 BPM grid) and loop bar multiples with equal-power seams.
    src_start = USER_PHASE
    while src_start < MUSIC_START:
        src_start += USER_BEAT
    src0 = ns(src_start)
    tail = x[:, src0:]
    bar = int(round(ns(USER_BEAT * 4)))
    nbars = max(1, tail.shape[1] // bar)
    loop = tail[:, : nbars * bar].copy()
    y = np.zeros((2, N))
    xf = int(round(USER_BEAT * 4 * 0.35))      # ~1.4 s equal-power crossfade at the loop seam
    pos = ns(MUSIC_START)
    starts = []
    while pos < N:
        take = min(loop.shape[1], N - pos)
        seg = loop[:, :take].copy()
        w = np.ones(take)
        if pos > 0:
            k = min(xf, take)
            w[:k] = np.sin(np.linspace(0, np.pi / 2, k)) ** 2
            seg[:, :k] += loop[:, loop.shape[1] - k:]      # carry the previous loop's tail through the seam
        if take == loop.shape[1]:
            k = min(xf, take)
            w[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
        y[:, pos: pos + take] += seg * w[None, :]
        starts.append(pos / SR)
        pos += take
        if take < loop.shape[1]:
            break
    # short fade-in on the cut-in and a 2.5 s outro under the last line ("so that his brother could live")
    a = ns(MUSIC_START)
    y[:, :a] *= np.linspace(0, 1, a)[None, :]
    e0 = ns(T.DUR - 2.6)
    y[:, e0:] *= (np.linspace(1, 0, N - e0) ** 1.4)[None, :]
    return y, {f"loop {i + 1} @{t:5.2f}s": (t, 0.0) for i, t in enumerate(starts)}

def speech_mask(voice):
    """1 while the voice speaks (from words.json), smoothed; keys the music duck"""
    with open(os.path.join(REPO, "out/memoryshop/voice/words.json")) as f:
        W = json.load(f)
    m = np.zeros(N)
    for w in W:
        a, b = ns(max(0.0, w["s"] - 0.05)), ns(min(T.DUR, w["e"] + 0.12))
        if b > a:
            m[a:b] = 1.0
    k = ns(0.10)
    m = np.convolve(m, np.ones(k) / k, mode="same")
    return np.clip(m, 0, 1)


# ---------------------------------------------------------------- limiter (4x look-ahead, true peak safe)
def limiter(x, ceil_db=-1.2):
    """true-peak limiter: 4x oversampled envelope, 6 ms look-ahead min gain, smooth release"""
    ceil = dbg(ceil_db)
    up = np.abs(signal.resample_poly(x, 4, 1, axis=1))
    env4 = up.max(axis=0)                                  # per 4x sample
    env = env4.reshape(-1, 4).max(axis=1)                  # back to 1x, max per sample
    env = np.maximum(env, np.abs(x).max(axis=0))
    # fast attack / slow release envelope follower on the peak signal
    att, rel = np.exp(-1.0 / (0.0012 * SR)), np.exp(-1.0 / (0.060 * SR))
    e = np.empty_like(env)
    prev = 0.0
    for i in range(len(env)):
        v = env[i]
        prev = v if v > prev else rel * prev + (1 - rel) * v
        e[i] = max(v, prev if prev > v else v)
    gain = np.minimum(1.0, ceil / np.maximum(e, 1e-9))
    look = ns(0.006)
    # look-ahead on a decimated grid (6 ms -> 1.2 kHz), then back up and smooth: cheap and still safe
    step = 40
    gd = gain[::step]
    k = max(1, look // step)
    gmin = gd.copy()
    for j in range(1, k + 1):
        gmin[:-j] = np.minimum(gmin[:-j], gd[j:])
    gs = np.interp(np.arange(len(gain)), np.arange(len(gd)) * step, gmin)
    gs = np.convolve(gs, np.ones(ns(0.003)) / ns(0.003), mode="same")
    y = x * gs[None, :]
    return y, float(20 * np.log10(max(1e-9, np.max(np.abs(y))))), int(np.sum(gs < 0.999))


def main():
    os.makedirs(OUTDIR, exist_ok=True)
    t0 = time.time()
    log("loading the voice")
    voice = load_voice()
    v_lufs = integrated(voice)
    log(f"voice: {v_lufs:.2f} LUFS, peak {true_peak(voice):.2f} dBTP, {voice.shape[1] / SR:.3f} s")

    log("building the music bed from the user's track (beat-locked)")
    music_st, mlevels = user_bed()
    m_lufs = integrated(music_st)
    log(f"music: {m_lufs:.2f} LUFS ({m_lufs - v_lufs:+.1f} LU vs voice), {len(mlevels)} bars")

    log("building the SFX")
    sfx_st, cues = sfx.render(v_lufs)
    s_lufs = integrated(sfx_st)
    log(f"sfx: {s_lufs:.2f} LUFS ({s_lufs - v_lufs:+.1f} LU vs voice)")

    # ---------------------------------------------------------------- levels: voice untouched, music bed ducked under speech
    mask = speech_mask(voice)
    duck = dbg(-DUCK_DB * mask)            # 1.0 in the gaps, -3 dB under speech
    music_lv = music_st * dbg(MUSIC_BED - (m_lufs - v_lufs)) * duck[None, :]
    # sfx stem: every cue was already placed -6 dB under the voice against the voice loudness,
    # so the stem only needs to come up to the voice's own level
    sfx_lv = sfx_st * dbg(-(s_lufs - v_lufs) + SFX_DB_TRIM)
    mix = voice + music_lv + sfx_lv
    # master gain to target: measure the pre-master mix, then a gentle pre-limiter trim
    pre = integrated(mix)
    gain = dbg(TARGET_LUFS - pre)
    mix = mix * gain
    log(f"pre-master levels: voice {integrated(voice * gain):.1f}, music {integrated(music_lv * gain):.1f}, sfx {integrated(sfx_lv * gain):.1f} LUFS")

    log("limiting")
    # iterate: loudness and peak both depend on each other, so converge in a few passes
    trim = 0.0
    for it in range(5):
        out, pk, ngr = limiter(mix * dbg(trim), CEIL_DBTP)
        lf = integrated(out)
        if abs(lf - TARGET_LUFS) < 0.06:
            break
        trim += (TARGET_LUFS - lf) * (1.0 if it == 0 else 0.9)
    log(f"master: {integrated(out):.2f} LUFS, true peak {true_peak(out):.2f} dBTP, {ngr} limited samples, trim {trim:+.2f} dB")

    mg = dbg(trim)
    write_wav(os.path.join(OUTDIR, "mix.wav"), out, bits=24)
    write_wav(os.path.join(OUTDIR, "stem_voice.wav"), voice * mg, bits=24)
    write_wav(os.path.join(OUTDIR, "stem_music.wav"), music_lv * mg, bits=24)
    write_wav(os.path.join(OUTDIR, "stem_sfx.wav"), sfx_lv * mg, bits=24)

    # ---------------------------------------------------------------- cue sheet
    lines = ["# The Memory Shop - sound report", "",
             f"voice  {v_lufs:6.2f} LUFS (unprocessed)", f"music  {m_lufs:6.2f} LUFS (user track, {USER_BPM:.0f} BPM) -> bed at {MUSIC_BED:.1f} LU under the voice, ducked {DUCK_DB:.0f} dB while speech",
             f"sfx    {s_lufs:6.2f} LUFS  -> events at -6 dB under the voice", "",
             f"master {integrated(out):6.2f} LUFS, true peak {true_peak(out):5.2f} dBTP, {T.DUR:.3f} s", "",
             "## music map"]
    for k, (L, _tgt) in sorted(mlevels.items()):
        lines.append(f"- {k:14s} starts {L:6.2f} s")
    lines += ["", "## sound cues (shot, time, level relative to the voice)"]
    for c in cues:
        sh = T.shot_at(c.t)
        lines.append(f"- {c.t:6.2f}s  shot {sh:2d} {T.NAMES[sh]:34s} {c.kind:4s} {c.name:16s} {c.measured:+6.1f} LU  {c.desc}")
    # ---------------------------------------------------------------- measured balance in the gaps between sentences
    from dsp import integrated as _I
    win = ns(1.0)
    rows = []
    for a0 in range(0, N - win, win):
        if np.max(np.abs(voice[:, a0:a0 + win])) < 1e-3:
            continue
        rows.append(_I(music_lv[:, a0:a0 + win]) - _I(voice[:, a0:a0 + win]))
    if rows:
        lines += ["", f"music vs voice under speech (1 s windows): median {np.median(rows):+.1f} LU, p10 {np.percentile(rows, 10):+.1f}, p90 {np.percentile(rows, 90):+.1f} (target {MUSIC_BED:+.1f})"]
    lines += ["", "## shots"]
    for i, (a, b) in sorted(T.SHOTS.items()):
        lines.append(f"- {i:2d}  {a / T.FPS:6.2f} - {b / T.FPS:6.2f} s  {T.NAMES[i]}")
    with open(os.path.join(OUTDIR, "cues.md"), "w") as f:
        f.write("\n".join(lines) + "\n")

    log(f"done in {time.time() - t0:.1f} s -> {OUTDIR}")
    return out


if __name__ == "__main__":
    main()
