// DOPAMINE LOOP: a constant beat-locked reward schedule over the whole film.
//
// Everything pulses to the user's track (94 BPM, first downbeat at 0.415 s, measured from the mp3) and to the
// voice's own word onsets, so a visual reward lands on every beat and a bigger one on every punch word.
// Per frame there are always >= 3 layers running (beat ring + spark burst + drifting streak particles), plus
// 16-frame reel-change hits on every shot cut, confetti/star bursts on shot beats and bloom on every frame.
import { createCanvas } from "@napi-rs/canvas";
import { LOOKS } from "./math";
import { W, H, SHOTS } from "./story";

export const BPM = 94;
export const BEAT = 60 / BPM;          // 0.6383 s
export const PHASE = 0.415;            // first downbeat offset in the track
export const BAR = BEAT * 4;           // 2.553 s

/** beat index sounding at time t; the beat "ring" fires at t = PHASE + k*BEAT */
export const beatAt = (t: number) => {
  const u = (t - PHASE) / BEAT;
  const k = Math.floor(u);
  return { k, since: (u - k) * BEAT, phase: u - k };
};

// ------------------------------------------------------------------ palette (reference: saturated, hot pinks / cyans / gold)
const PAL = ["#ff4d6d", "#ffd23f", "#3ec6ff", "#ff8f3f", "#8affc1", "#c77dff", "#ffe9b0", "#ff6fd8"];

// tiny deterministic hash noise
const hash = (n: number) => {
  let x = (n | 0) * 374761393;
  x = (x ^ (x >>> 13)) * 1274126177;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};

// ------------------------------------------------------------------ punch words: bigger hit, timed 2 f before the word
/** [time, strength] — the story's emotional/narrative peaks (from the aligned words.json) */
export const PUNCHES: [number, number][] = [
  [0.06, 0.9],   // "In"
  [2.95, 1.0],   // "nobody"
  [7.79, 1.0],   // "best"
  [13.10, 1.2],  // "forgot me"
  [16.76, 1.0],  // "own name"
  [21.76, 0.8],  // "hospital"
  [24.01, 1.1],  // "truth"
  [26.07, 1.0],  // "Leo"
  [31.06, 1.1],  // "nothing left"
  [35.77, 0.9],  // "too young"
  [40.39, 1.0],  // "walked out"
  [43.32, 1.0],  // "cried"
  [45.78, 1.3],  // "birthday"
  [49.64, 0.9],  // "bill"
  [52.72, 1.2],  // "Jack"
  [55.34, 1.0],  // "understood"
  [60.12, 1.4],  // "live"
];

/** strength of the punch in the last 14 frames (0 after) */
export const punchAt = (f: number) => {
  let s = 0;
  for (const [t, k] of PUNCHES) {
    const d = f / 30 - (t - 0.05);
    if (d >= 0 && d < 0.47) s = Math.max(s, k * Math.exp(-d * 7.5));
  }
  return s;
};

/** a reel-change hit on every shot cut */
const cutAt = (f: number) => {
  for (const s of SHOTS) {
    if (s.id === 1) continue;
    const d = f - s.a;
    if (d >= 0 && d < 18) return Math.exp(-d / 4.2);
  }
  return 0;
};

// ------------------------------------------------------------------ kit
const glowBall = (g: any, x: number, y: number, r: number, col: string, a: number) => {
  if (r < 0.5 || a <= 0.001) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(255,255,255,${a})`);
  gr.addColorStop(0.28, hexA(col, a * 0.9));
  gr.addColorStop(1, hexA(col, 0));
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
};

const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** soft four-point sparkle (the classic "shing") */
export const sparkle = (g: any, x: number, y: number, r: number, a: number, rot = 0) => {
  if (a <= 0.004 || r < 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalCompositeOperation = "lighter";
  g.fillStyle = `rgba(255,252,235,${a})`;
  g.beginPath();
  // vertical + horizontal lens spike
  g.moveTo(0, -r);
  g.quadraticCurveTo(r * 0.11, -r * 0.11, r, 0);
  g.quadraticCurveTo(r * 0.11, r * 0.11, 0, r);
  g.quadraticCurveTo(-r * 0.11, r * 0.11, -r, 0);
  g.quadraticCurveTo(-r * 0.11, -r * 0.11, 0, -r);
  g.fill();
  g.globalCompositeOperation = "screen";
  g.fillStyle = hexA("#ffe9b0", a * 0.5);
  g.beginPath(); g.arc(0, 0, r * 0.34, 0, 6.284); g.fill();
  g.restore();
};

// ------------------------------------------------------------------ frame pulse camera (punch-in on every beat)
export type CamFx = { zoom: number; dx: number; dy: number };
export const camFx = (f: number, W2: number, H2: number): CamFx => {
  const b = beatAt(f / 30);
  const be = Math.exp(-b.since / 0.11);              // shallow zoom kick on each beat (4-5 frames)
  const cut = cutAt(f);
  const punch = punchAt(f);
  const zoom = 1 + 0.022 * be + 0.03 * cut + 0.012 * punch;
  // alternating micro-shake on 8ths: never zero, so the frame is always alive
  const s = 0.0009 * W2;
  const dx = s * (Math.sin(f * 0.9) * 0.6 + Math.sin(f * 2.3) * 0.3);
  const dy = s * (Math.cos(f * 1.1) * 0.5);
  return { zoom, dx, dy };
};

export const applyCam = (g: any, cam: CamFx, W2: number, H2: number) => {
  const z = Math.min(1.09, cam.zoom);
  g.translate(W2 / 2 + cam.dx, H2 / 2 + cam.dy);
  g.scale(z, z);
  g.translate(-W2 / 2, -H2 / 2);
};

// ------------------------------------------------------------------ background effect (behind the world, every frame)
export const drawBackFx = (
  g: any, f: number, W2: number, H2: number, light: string,
  o: { base?: number; glow?: { x: number; y: number; r: number; col: string; a: number }[]; motes?: number } = {}
) => {
  const t = f / 30;
  const b = beatAt(t);
  const L = (LOOKS as any)[light] ?? LOOKS.day;
  const k = H2 / 2560;

  // 1. living radial gradient: the sky/backdrop breathes on the beat
  const pulse = 0.5 + 0.5 * Math.exp(-b.since / 0.16);
  const cx = W2 * (0.5 + 0.05 * Math.sin(t * 0.23));
  const cy = H2 * (0.42 + 0.03 * Math.cos(t * 0.31));
  const rr = H2 * (0.78 + 0.05 * pulse);
  const warm = light === "golden" ? "#ffb066" : light === "dusk" ? "#8f7fd6" : "#cfe6ff";
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
  gr.addColorStop(0, hexA(warm, 0.20 + 0.10 * pulse));
  gr.addColorStop(0.55, hexA(L.skyMid as string, 0.09));
  gr.addColorStop(1, hexA(L.skyTop as string, 0.14));
  g.save();
  g.globalCompositeOperation = "overlay";
  g.fillStyle = gr;
  g.fillRect(0, 0, W2, H2 * 0.82);
  g.restore();

  // 1b. ambient orbs: six big, soft, slowly orbiting colour discs (drawn behind the world so they never cover a face)
  g.save();
  g.globalCompositeOperation = "screen";
  for (let i = 0; i < 6; i++) {
    const ox = W2 * (0.12 + 0.76 * hash(i * 13 + 2));
    const oy = H2 * (0.10 + 0.60 * hash(i * 19 + 7));
    const orb = H2 * (0.05 + 0.07 * hash(i * 23 + 5)) * (1 + 0.12 * pulse);
    const col = PAL[(i * 3 + 1) % PAL.length];
    const a = (0.045 + 0.03 * hash(i * 7)) * (0.75 + 0.5 * pulse);
    const bgr = g.createRadialGradient(ox, oy, 0, ox, oy, orb);
    bgr.addColorStop(0, hexA(col, a * 1.5));
    bgr.addColorStop(0.55, hexA(col, a * 0.7));
    bgr.addColorStop(1, hexA(col, 0));
    g.fillStyle = bgr;
    g.beginPath(); g.arc(ox, oy, orb, 0, 6.284); g.fill();
  }
  g.restore();

  // 2. slow god rays from the top, swinging a few degrees (screen, 5-7 ms)
  const nray = 7;
  g.save();
  g.globalCompositeOperation = "screen";
  for (let i = 0; i < nray; i++) {
    const a0 = -0.62 + i * (1.24 / (nray - 1)) + 0.06 * Math.sin(t * 0.5 + i * 0.9);
    const wdt = (0.010 + 0.007 * Math.sin(t * 0.4 + i * 2.1)) * W2;
    const lg = g.createLinearGradient(W2 * 0.5, -H2 * 0.1, W2 * 0.5 + Math.sin(a0) * H2, Math.cos(a0) * H2);
    const al = (light === "golden" ? 0.075 : 0.045) * (0.7 + 0.5 * pulse);
    lg.addColorStop(0, hexA("#fff3d2", al));
    lg.addColorStop(1, hexA("#fff3d2", 0));
    g.fillStyle = lg;
    g.beginPath();
    const tipx = W2 * 0.5 + Math.tan(a0) * H2 * 0.2;
    g.moveTo(tipx - wdt * 0.25, -10);
    g.lineTo(tipx + wdt * 0.25, -10);
    g.lineTo(tipx + Math.tan(a0) * H2 + wdt, H2 + 10);
    g.lineTo(tipx + Math.tan(a0) * H2 - wdt, H2 + 10);
    g.closePath();
    g.fill();
  }
  g.restore();

  // 3. colour bokeh discs drifting up, out of focus (screen)
  const nm = o.motes ?? 16;
  g.save();
  g.globalCompositeOperation = "screen";
  for (let i = 0; i < nm; i++) {
    const sp = 0.010 + 0.016 * hash(i * 7 + 3);
    const y = H2 * (1.02 - ((t * sp + hash(i * 13 + 1)) % 1.05));
    const x = W2 * (hash(i * 29 + 5) + 0.05 * Math.sin(t * (0.4 + hash(i) * 0.5) + i));
    const r = H2 * (0.012 + 0.03 * hash(i * 17 + 9));
    const col = PAL[i % PAL.length];
    const a = (0.05 + 0.05 * hash(i * 3 + 2)) * (0.7 + 0.5 * pulse);
    const bgr = g.createRadialGradient(x, y, r * 0.2, x, y, r);
    bgr.addColorStop(0, hexA(col, a * 1.2));
    bgr.addColorStop(0.7, hexA(col, a * 0.55));
    bgr.addColorStop(1, hexA(col, 0));
    g.fillStyle = bgr;
    g.beginPath(); g.arc(x, y, r, 0, 6.284); g.fill();
  }
  g.restore();
};

// ------------------------------------------------------------------ foreground loop (over the world, every frame)
export const drawFrontFx = (
  g: any, f: number, W2: number, H2: number, light: string,
  o: { streak?: number; burst?: [number, number, number]; sparks?: number } = {}
) => {
  const t = f / 30;
  const b = beatAt(f / 30);
  const k = H2 / 2560;
  const be = Math.exp(-b.since / 0.10);        // ring pulse on every beat
  const cut = cutAt(f);
  const punch = punchAt(f);
  const hit = Math.max(be * 0.55, cut, punch);

  // A. beat "breathe": a soft luminous bloom from the upper third on each beat (no hard ring edge)
  g.save();
  g.globalCompositeOperation = "screen";
  {
    const rad = H2 * (0.34 + 0.20 * b.since / BEAT);
    const a = 0.075 * be;
    const rg = g.createRadialGradient(W2 / 2, H2 * 0.40, 0, W2 / 2, H2 * 0.40, rad);
    rg.addColorStop(0, hexA("#ffeab4", a));
    rg.addColorStop(0.55, hexA("#ffeab4", a * 0.55));
    rg.addColorStop(1, hexA("#ffeab4", 0));
    g.fillStyle = rg;
    g.fillRect(0, 0, W2, H2);
  }
  g.restore();

  // B. edge speed streaks on the beat: short radial dashes hugging the frame border (never across the subject)
  g.save();
  g.globalCompositeOperation = "screen";
  const ns = o.streak ?? 10;
  for (let i = 0; i < ns; i++) {
    const life = (b.since / BEAT + hash(i * 5 + 11)) % 1;
    const fade = Math.sin(Math.PI * life) ** 2;
    if (fade < 0.05) continue;
    const edge = i % 4;
    const u = hash(i * 31 + 7);
    const inset = H2 * (0.02 + 0.10 * (1 - fade));
    let x0: number, y0: number, ang: number;
    if (edge === 0) { x0 = W2 * u; y0 = inset; ang = Math.PI * (0.62 + 0.26 * hash(i)); }
    else if (edge === 1) { x0 = W2 - inset; y0 = H2 * u; ang = Math.PI * (0.9 + 0.24 * hash(i)); }
    else if (edge === 2) { x0 = W2 * u; y0 = H2 - inset; ang = Math.PI * (1.62 + 0.24 * hash(i)); }
    else { x0 = inset; y0 = H2 * u; ang = Math.PI * (1.9 + 0.22 * hash(i)); }
    const len = H2 * (0.05 + 0.09 * hash(i * 7 + 2));
    const wdt = Math.max(1.5, 3.0 * k * (0.6 + hash(i) * 0.9));
    const a = 0.30 * fade;
    const grd = g.createLinearGradient(x0, y0, x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    grd.addColorStop(0, hexA("#fff4d8", 0));
    grd.addColorStop(0.45, hexA("#fff4d8", a));
    grd.addColorStop(1, hexA("#ffffff", 0));
    g.strokeStyle = grd; g.lineWidth = wdt; g.lineCap = "round";
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len); g.stroke();
  }
  g.restore();

  // C. sparkle bursts: confetti dots + four-point stars flying out, re-seeded every 2 beats
  const seed = Math.floor(b.k / 2);
  const since = b.since + (b.k % 2) * BEAT;
  const burstLife = Math.min(1, since / (BEAT * 1.6));
  if (burstLife < 1) {
    const cxp = W2 * (0.10 + 0.80 * hash(seed * 7 + 1));
    const cyp = H2 * (0.14 + 0.56 * hash(seed * 11 + 5));
    const nn = o.sparks ?? 26;
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < nn; i++) {
      const ang = (i / nn) * 6.284 + hash(seed * 13 + i) * 1.2;
      const spd = H2 * (0.12 + 0.26 * hash(seed * 17 + i * 3));
      const d = spd * (1 - Math.exp(-burstLife * 3.4)) * 1.6;
      const x = cxp + Math.cos(ang) * d;
      const y = cyp + Math.sin(ang) * d + H2 * 0.06 * burstLife * burstLife;
      const a = (1 - burstLife) ** 1.6 * 1.0;
      const col = PAL[(seed + i) % PAL.length];
      if (i % 3 === 0) sparkle(g, x, y, Math.max(3, H2 * 0.012 * (1 - burstLife * 0.5)), a, ang);
      else { g.fillStyle = hexA(col, a * 0.95); const r = Math.max(1.8, H2 * 0.006 * (1 - burstLife * 0.35)); g.beginPath(); g.arc(x, y, r, 0, 6.284); g.fill(); }
      // confetti shard (tiny rotated rectangle) on every 4th particle
      if (i % 4 === 1) {
        g.save(); g.translate(x, y); g.rotate(ang + burstLife * 5);
        g.fillStyle = hexA(PAL[(seed + i + 2) % PAL.length], a * 0.9);
        g.fillRect(-H2 * 0.004, -H2 * 0.0016, H2 * 0.008, H2 * 0.0032);
        g.restore();
      }
    }
    g.restore();
  }

  // D. the punch hit: radial sunburst + flash star on the word, decaying over ~10 f
  if (punch > 0.06) {
    g.save();
    g.globalCompositeOperation = "screen";
    const a = Math.min(1, punch) * 0.5;
    const nr = 22;
    const rot = f * 0.05;
    for (let i = 0; i < nr; i++) {
      const ang = rot + (i / nr) * 6.284;
      const wdt = 0.012 + 0.01 * hash(i * 7);
      g.fillStyle = hexA(i % 2 ? "#ffe9b0" : PAL[i % PAL.length], a * (0.5 + 0.5 * hash(i * 3)));
      g.beginPath();
      g.moveTo(W2 / 2, H2 * 0.5);
      g.lineTo(W2 / 2 + Math.cos(ang - wdt) * H2 * 1.1, H2 * 0.5 + Math.sin(ang - wdt) * H2 * 1.1);
      g.lineTo(W2 / 2 + Math.cos(ang + wdt) * H2 * 1.1, H2 * 0.5 + Math.sin(ang + wdt) * H2 * 1.1);
      g.closePath(); g.fill();
    }
    g.restore();
    sparkle(g, W2 * 0.5, H2 * 0.46, H2 * 0.22 * punch, 0.9 * punch, 0.3);
  }

  // D2. punch-word ambient sparkle rain: 14 glitter motes drifting up anywhere in frame
  if (punch > 0.04) {
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 14; i++) {
      const ph = hash(i * 37 + 3);
      const x = W2 * (0.05 + 0.9 * hash(i * 11 + 5)) + W2 * 0.02 * Math.sin(t * 2 + i);
      const y = H2 * (0.95 - ((ph + t * (0.15 + 0.2 * hash(i))) % 1));
      const a = punch * (0.25 + 0.35 * hash(i * 5));
      g.fillStyle = hexA(i % 2 ? "#fff6d8" : PAL[i % PAL.length], a);
      g.beginPath(); g.arc(x, y, Math.max(1.5, H2 * 0.0028), 0, 6.284); g.fill();
    }
    g.restore();
  }

  // E. anchor effect (used by the caller for the character's own halo)
  if (o.burst) {
    const [bx, by, ba] = o.burst;
    glowBall(g, bx, by, H2 * 0.05 * (0.7 + 0.5 * hit), "#ffd23f", 0.25 * ba * (0.4 + 0.6 * hit));
    sparkle(g, bx, by - H2 * 0.04, H2 * 0.05 * (0.5 + hit), 0.7 * ba * (0.3 + 0.7 * hit), f * 0.08);
  }
};

// ------------------------------------------------------------------ bloom (highlight-only, cheap: 1/6-scale)
// Threshold by multiplying the frame with itself at 1/6 scale twice: white stays white, mid-tones collapse to
// near-black, so the blur that follows only carries real highlights (windows, sun, glows, sparkles).
export const BLOOM_BY_SET: Record<string, number> = {
  // bright, window-filled interiors must not turn into milk; night/street exteriors can take the full veil
  hallway_meet: 0.13, class: 0.20, class_ima: 0.20, class_name: 0.20, corridor: 0.26,
  ward: 0.24, ward_close: 0.24, ward_bill: 0.24, shop: 0.40, shop_photo: 0.40, counter_dark: 0.40,
  memory_cake: 0.42, street: 0.42, street_walk: 0.42, street_night: 0.44,
};
export const bloom = (g: any, src: any, W2: number, H2: number, strength = 0.5) => {
  const q = bloomQ(W2, H2);
  const qg = q.getContext("2d");
  qg.setTransform(1, 0, 0, 1, 0, 0);
  qg.globalAlpha = 1;
  qg.globalCompositeOperation = "source-over";
  qg.clearRect(0, 0, q.width, q.height);
  qg.drawImage(src, 0, 0, q.width, q.height);
  qg.globalCompositeOperation = "multiply";
  qg.drawImage(src, 0, 0, q.width, q.height);
  qg.drawImage(src, 0, 0, q.width, q.height);
  qg.globalCompositeOperation = "source-over";
  // blur + lift the surviving highlights back up so the veil reads as glow, not haze
  const q2 = bloomQ2(W2, H2);
  const q2g = q2.getContext("2d");
  q2g.setTransform(1, 0, 0, 1, 0, 0);
  q2g.globalAlpha = 1;
  q2g.globalCompositeOperation = "source-over";
  q2g.clearRect(0, 0, q.width, q.height);
  q2g.filter = "blur(4px) brightness(2.6) saturate(1.5)";
  q2g.drawImage(q, 0, 0);
  q2g.filter = "none";
  g.save();
  g.globalCompositeOperation = "screen";
  g.globalAlpha = strength;
  g.drawImage(q2, 0, 0, W2, H2);
  g.restore();
};
const bloomQ2: (w: number, h: number) => any = (() => {
  let cache: any = null;
  return (w: number, h: number) => {
    if (!cache || cache.width !== Math.round(w / 6)) {
      cache = createCanvas(Math.round(w / 6), Math.round(h / 6));
    }
    return cache;
  };
})();
const bloomQ: (w: number, h: number) => any = (() => {
  let cache: any = null;
  return (w: number, h: number) => {
    if (!cache || cache.width !== Math.round(w / 6)) {
      cache = createCanvas(Math.round(w / 6), Math.round(h / 6));
    }
    return cache;
  };
})();

// ------------------------------------------------------------------ cinematic depth: tilt-shift band blur
// The skill wants DOF on ~1/3 of screen time with the focus on the eyes; we get a believable version on a
// flat canvas by keeping a sharp horizontal band around the subject and softly blurring above and below it.
// Cost: two 1/4-scale blurs + two gradients (~20 ms at 2K).
const depthQ: (w: number, h: number, i: number) => any = (() => {
  const cache: any[] = [];
  return (w: number, h: number, i: number) => {
    const ww = Math.round(w / 4), hh = Math.round(h / 4);
    if (!cache[i] || cache[i].width !== ww) cache[i] = createCanvas(ww, hh);
    return cache[i];
  };
})();
export const depthPass = (g: any, W2: number, H2: number, focusY: number, strength = 1) => {
  if (strength <= 0.02) return;
  const w4 = Math.round(W2 / 4), h4 = Math.round(H2 / 4);
  const q = depthQ(W2, H2, 0);
  const qg = q.getContext("2d");
  qg.setTransform(1, 0, 0, 1, 0, 0);
  qg.globalAlpha = 1; qg.globalCompositeOperation = "source-over";
  qg.filter = "blur(3.2px)";
  qg.clearRect(0, 0, w4, h4);
  qg.drawImage(g.canvas, 0, 0, w4, h4);
  qg.filter = "none";
  // mask: sharp around focusY, blurry away from it (band half-height ~16% of the frame)
  const m = depthQ(W2, H2, 1);
  const mg = m.getContext("2d");
  mg.setTransform(1, 0, 0, 1, 0, 0);
  mg.globalCompositeOperation = "source-over";
  mg.clearRect(0, 0, w4, h4);
  const fy = focusY / 4, bh = H2 * 0.165 / 4;
  const lg = mg.createLinearGradient(0, 0, 0, h4);
  const aNear = 0.60 * strength;
  const stops = [
    [0, aNear],
    [Math.max(0.001, (fy - bh * 2.1) / h4), aNear],
    [Math.max(0.002, (fy - bh) / h4), 0],
    [Math.min(0.999, (fy + bh) / h4), 0],
    [Math.min(0.9998, (fy + bh * 2.4) / h4), aNear * 0.85],
    [1, aNear * 0.9],
  ];
  for (const [p, a] of stops) lg.addColorStop(Math.max(0, Math.min(1, p)), `rgba(0,0,0,${a})`);
  mg.fillStyle = lg;
  mg.fillRect(0, 0, w4, h4);
  g.save();
  const up = depthQ(W2, H2, 2);
  const ug = up.getContext("2d");
  ug.setTransform(1, 0, 0, 1, 0, 0);
  ug.clearRect(0, 0, w4, h4);
  ug.drawImage(q, 0, 0);
  ug.globalCompositeOperation = "destination-in";
  ug.drawImage(m, 0, 0);
  ug.globalCompositeOperation = "source-over";
  g.drawImage(up, 0, 0, W2, H2);
  g.restore();
};

// ------------------------------------------------------------------ full-frame punch flash
export const flash = (g: any, W2: number, H2: number, f: number) => {
  const p = punchAt(f);
  const c = cutAt(f);
  const a = Math.min(0.42, p * 0.30 + c * 0.16);
  if (a < 0.01) return;
  g.save();
  g.globalCompositeOperation = "screen";
  g.fillStyle = `rgba(255,248,232,${a})`;
  g.fillRect(0, 0, W2, H2);
  g.restore();
};

// ------------------------------------------------------------------ saturation / contrast grade (2K, cached canvas)
const gq: (w: number, h: number) => any = (() => {
  let cache: any = null;
  return (w: number, h: number) => {
    if (!cache || cache.width !== w) {
      cache = createCanvas(w, h);
    }
    return cache;
  };
})();
export const punchGrade = (g: any, W2: number, H2: number, f: number) => {
  const b = beatAt(f / 30);
  const be = Math.exp(-b.since / 0.14);
  const sat = 1.14 + 0.06 * be;
  const con = 1.07 + 0.03 * be;
  const tmp = gq(W2, H2);
  const tg = tmp.getContext("2d");
  tg.setTransform(1, 0, 0, 1, 0, 0);
  tg.globalAlpha = 1; tg.globalCompositeOperation = "source-over";
  tg.filter = `saturate(${sat.toFixed(3)}) contrast(${con.toFixed(3)})`;
  tg.clearRect(0, 0, W2, H2);
  tg.drawImage(g.canvas, 0, 0);
  tg.filter = "none";
  g.clearRect(0, 0, W2, H2);
  g.drawImage(tmp, 0, 0);
};
