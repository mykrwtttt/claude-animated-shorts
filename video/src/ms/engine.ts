// Frame engine: sky + sun + clouds, scene draw, lens blur (skill's thin-lens DF), grade, vignette, grain.
import { createCanvas } from "@napi-rs/canvas";
import { Scene, drawScene, makePx } from "./world";
import { LOOKS, V3, normalize, sub, dot } from "./math";
import * as P from "./paint";

export type SkyOpts = { sun?: boolean; clouds?: number; seed?: number; shafts?: boolean; horizonGlow?: number; fogBand?: number; city?: boolean };

export const sky = (g: any, W: number, H: number, light: keyof typeof LOOKS, cam: { pos: V3; look: V3; fov: number }, o: SkyOpts = {}) => {
  const L = LOOKS[light];
  // screen height of the horizon (from the camera pitch)
  const ez = normalize(sub(cam.look, cam.pos));
  // screen horizon: pitch relative to the camera's eye level, NOT the look direction (a look at 3-4 m makes
  // the naive pitch put the horizon at the top of the frame)
  const pitch = Math.atan2(cam.pos[1] - 1.6, 24);
  const f = H / 2 / Math.tan((cam.fov * Math.PI) / 360);
  const horizon = H / 2 + Math.tan(pitch) * f;
  const gr = g.createLinearGradient(0, Math.min(horizon - H * 0.9, 0), 0, horizon + H * 0.02);
  gr.addColorStop(0, L.skyTop);
  gr.addColorStop(0.55, L.skyMid);
  gr.addColorStop(1, L.skyHorizon);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  // haze band just above the horizon
  const hz = g.createLinearGradient(0, horizon - H * 0.22, 0, horizon + 4);
  hz.addColorStop(0, "rgba(255,255,255,0)");
  hz.addColorStop(1, L.skyHorizon);
  g.fillStyle = hz; g.fillRect(0, horizon - H * 0.22, W, H * 0.22 + 4);
  // sun
  if (o.sun !== false) {
    const sd = L.sunDir;
    const sx = W / 2 + (sd[0] / Math.max(0.2, Math.abs(sd[2]))) * f * 0.35;
    const sy = horizon - (sd[1] * f) * 1.15;
    const R = H * (light === "golden" ? 0.12 : 0.05);
    const gg = g.createRadialGradient(sx, sy, 0, sx, sy, R);
    gg.addColorStop(0, light === "golden" ? "rgba(255,236,190,0.95)" : "rgba(255,252,238,0.9)");
    gg.addColorStop(0.35, light === "golden" ? "rgba(255,203,132,0.55)" : "rgba(255,246,214,0.35)");
    gg.addColorStop(1, "rgba(255,240,200,0)");
    g.fillStyle = gg; g.fillRect(sx - R, sy - R, R * 2, R * 2);
    if (light === "golden") {
      const gg2 = g.createRadialGradient(sx, sy, 0, sx, sy, R * 3.2);
      gg2.addColorStop(0, "rgba(255,220,170,0.35)");
      gg2.addColorStop(1, "rgba(255,220,170,0)");
      g.fillStyle = gg2; g.fillRect(sx - R * 3.2, sy - R * 3.2, R * 6.4, R * 6.4);
    }
  }
  // painted clouds
  const n = o.clouds ?? 5;
  const R = P.rng(o.seed ?? 3);
  for (let i = 0; i < n; i++) {
    const cx = R() * W * 1.4 - W * 0.2, cy = horizon - H * (0.10 + R() * 0.5);
    const s = H * (0.035 + R() * 0.05);
    g.save();
    g.fillStyle = light === "golden" ? "rgba(255,214,190,0.55)" : "rgba(255,255,255,0.72)";
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      g.ellipse(cx + (k - 2) * s * 0.9, cy + Math.sin(k * 2.1 + i) * s * 0.25, s * (0.7 + R() * 0.5), s * (0.42 + R() * 0.3), 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  // sun shafts (wide, low golden beams)
  if (o.shafts) {
    g.save();
    g.globalCompositeOperation = "screen";
    for (let i = 0; i < 6; i++) {
      const a0 = -0.5 + i * 0.18;
      g.save();
      g.translate(W * 0.18, horizon * 0.75);
      g.rotate(a0);
      const lg = g.createLinearGradient(0, 0, 0, H * 0.9);
      lg.addColorStop(0, "rgba(255,226,170,0.20)");
      lg.addColorStop(1, "rgba(255,226,170,0)");
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(-W * 0.03, 0); g.lineTo(W * 0.03, 0); g.lineTo(W * 0.16, H * 0.9); g.lineTo(-W * 0.1, H * 0.9); g.closePath(); g.fill();
      g.restore();
    }
    g.restore();
  }
  return horizon;
};

/** far backdrop: a low band of painted town roofs / hills behind the world */
export const backdrop = (g: any, W: number, H: number, horizon: number, col: string, seed = 9, density = 1) => {
  const R = P.rng(seed);
  g.save();
  g.fillStyle = col;
  const baseY = horizon + H * 0.01;
  for (let pass = 0; pass < 2; pass++) {
    g.globalAlpha = pass === 0 ? 0.55 : 0.85;
    let x = -W * 0.1;
    while (x < W * 1.1) {
      const w = (0.04 + R() * 0.06) * W * density;
      const h = (0.02 + R() * 0.05) * H * density;
      g.fillRect(x, baseY - h, w, h + 2);
      if (R() > 0.6) { // roof
        g.beginPath(); g.moveTo(x - w * 0.06, baseY - h); g.lineTo(x + w / 2, baseY - h - w * 0.18); g.lineTo(x + w * 1.06, baseY - h); g.closePath(); g.fill();
      }
      x += w * (0.7 + R() * 0.5);
    }
  }
  g.restore();
};

export const cloudsInSky = sky;

// ------------------------------------------------------------------ post
/** depth-aware lens blur. mask = distance from the focus point in metres (same grid as the frame), stored in a small
 *  canvas (W/8 x H/8). Sharp foreground (cards / subject) comes back by re-drawing `sharp` through the mask. */
// module-level scratch canvases, one per size (canvas memory is never reclaimed by the native side)
const SCRATCH: Record<string, any> = {};
export const scratch = (w: number, h: number) => {
  const k = `${w}x${h}`;
  if (!SCRATCH[k]) SCRATCH[k] = createCanvas(w, h);
  return SCRATCH[k];
};

export const lensBlur = (dst: any, sharp: any, mask: any, W: number, H: number, cInf: number, focusDepth: number) => {
  const g = dst.getContext("2d");
  g.clearRect(0, 0, W, H);
  g.drawImage(sharp, 0, 0);
  if (cInf < 0.5) return;
  const far = createCanvas(W, H), fg = far.getContext("2d");
  fg.filter = `blur(${Math.min(40, cInf * (H / 1080)).toFixed(2)}px)`;
  fg.drawImage(sharp, 0, 0);
  const mid = createCanvas(W, H), mg = mid.getContext("2d");
  mg.filter = `blur(${Math.min(22, cInf * 0.45 * (H / 1080)).toFixed(2)}px)`;
  mg.drawImage(sharp, 0, 0);
  // compose far, then carve the sharp subject back using the depth mask
  g.save();
  g.globalAlpha = 0.9; g.drawImage(far, 0, 0);
  const lite = createCanvas(W, H), lg = lite.getContext("2d");
  lg.drawImage(mid, 0, 0);
  lg.globalCompositeOperation = "destination-in";
  lg.drawImage(mask, 0, 0, W, H);
  g.globalAlpha = 0.85; g.drawImage(lite, 0, 0);
  const close = createCanvas(W, H), cg = close.getContext("2d");
  cg.drawImage(sharp, 0, 0);
  cg.globalCompositeOperation = "destination-in";
  cg.drawImage(mask, 0, 0, W, H);
  g.globalAlpha = 1; g.drawImage(close, 0, 0);
  g.restore();
};

export const grade = (g: any, W: number, H: number, o: { sat?: number; contrast?: number; warm?: string; lift?: string; vignette?: number; grain?: number }) => {
  const { sat = 1.08, contrast = 1.06, warm = "rgba(255,196,120,0.06)", lift = "rgba(40,52,80,0.06)", vignette = 0.32, grain = 0 } = o;
  g.save();
  g.globalCompositeOperation = "soft-light";
  g.fillStyle = warm; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "multiply";
  g.fillStyle = lift; g.fillRect(0, 0, W, H);
  g.restore();
  // contrast + saturation via a quick canvas filter pass (one cached canvas: @napi-rs never frees them)
  const tmp = scratch(W, H); const tg = tmp.getContext("2d");
  tg.setTransform(1, 0, 0, 1, 0, 0);
  tg.globalAlpha = 1; tg.globalCompositeOperation = "source-over";
  tg.filter = `saturate(${sat}) contrast(${contrast})`;
  tg.clearRect(0, 0, W, H);
  tg.drawImage(g.canvas, 0, 0);
  g.clearRect(0, 0, W, H);
  g.drawImage(tmp, 0, 0);
  if (vignette > 0) {
    const vg = g.createRadialGradient(W / 2, H * 0.46, H * 0.32, W / 2, H * 0.46, H * 0.78);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, `rgba(10,8,18,${vignette})`);
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }
};
