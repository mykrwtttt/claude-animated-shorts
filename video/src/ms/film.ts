// Film render: per frame -> build scene for the active shot(s), draw, blur, grade, crossfade.
import { createCanvas } from "@napi-rs/canvas";
import { SHOTS, TOTAL, FPS, W, H, XFADE, layersAt, shotAt } from "./story";
import { clamp01 } from "./util";
import { CROWD, IMA, JACK, LEO, KEEPER } from "./cast";
import * as S from "./sets";
import { drawScene } from "./world";
import { sky, grade } from "./engine";
import { lensBlur } from "./engine";
import * as T from "./toon";
import { camFx, applyCam, drawBackFx, drawFrontFx, bloom, BLOOM_BY_SET, flash, punchGrade, punchAt, depthPass } from "./fx";

export type FrameOpts = { W: number; H: number; scale: number };
/** 0 = flat, 1 = default cinematic band blur; the render CLI can override it per pass */
export let FX_DEPTH = 1;
export const setFxDepth = (v: number) => { FX_DEPTH = v; };

const buildShot = (id: number, t: number, W: number, H: number) => {
  const s = SHOTS[id - 1];
  const cam = s.cam(t);
  const light = s.light;
  const { pos, look } = cam;
  const fov = (cam.fov ?? s.fov ?? 48);
  const roll = cam.roll ?? 0;
  const C = { pos, look, fov, roll };
  switch (s.set) {
    case "street": case "street_walk": return S.setStreet(W, H, C, light);
    case "street_night": return S.setStreet(W, H, C, light, { night: true });
    case "class": case "class_ima": case "class_name": return S.setClass(W, H, C, light, { t });
    case "corridor": return S.setCorridor(W, H, C, light, t);
    case "ward": return S.setWard(W, H, C, light, {});          // no actors: the shots cast themselves
    case "ward_close": return S.setWard(W, H, C, light, {});
    case "ward_bill": return S.setWard(W, H, C, light, { bill: true, jack: false });   // casting is per shot
    case "shop": return S.setShop(W, H, C, light, { jack: true, keeper: true });
    case "shop_photo": return S.setShop(W, H, C, light, { jack: true, photo: true });
    case "counter_dark": return S.setShop(W, H, C, light, {});
    case "memory_cake": return S.setCake(W, H, C, light, t);
    case "hallway_meet": return S.setHallway(W, H, C, light, t);
    default: return S.setStreet(W, H, C, light);
  }
};

/** screen anchors of the characters in the active shot, filled by poseShot (effects halo the faces) */
let ANCHORS: { x: number; y: number; s: number }[] = [];
const note = (px: any, at: [number, number, number], hM = 1.72) => {
  const [sx, sy, z] = px.pt(at);
  if (z < 0.4 || sx < -200 || sx > 5000) return;
  const ppm = (px.proj as any).f / z;
  ANCHORS.push({ x: sx, y: sy - hM * 0.86 * ppm, s: hM * ppm });
};

/** all the acting lives here, keyed by shot id (the sets build the world only) */
const poseShot = (id: number, t: number, ctx: S.Ctx) => {
  ANCHORS = [];
  const dur = SHOTS[id - 1].b - SHOTS[id - 1].a;
  const u = clamp01(t / (dur / FPS));
  switch (id) {
    case 1: case 2: {
      // passers-by on the pavements + the far street, nobody turning into the shop
      const walkers: [number, number, number, number][] = [
        [3.75, -2.6, 1, 30], [3.7, 3.4, 1, 31], [-3.8, 1.2, -1, 32], [-3.75, 7.4, -1, 33], [1.0, -6.0, 1, 34], [-1.4, -9.0, -1, 35],
      ];
      for (const [x, z0, dir, seed] of walkers) {
        const spd = 0.42;                                   // a calm amble
        const zz = z0 + dir * (t * spd + (seed % 5) * 0.6);
        if (zz > 12 || zz < -18) continue;
        S.ACTSIDE(ctx, CROWD[seed % CROWD.length], { mode: "march", stride: 0.9, speed: spd, expr: "neutral", seed }, [x + (dir > 0 ? 0.35 : 0), 0, zz], 1.7, dir as any);
      }
      break;
    }
    case 3: {
      // Ima and Jack walking together, slow motion, from the left to the right of frame
      // they actually cover ground at a slow, warm-memory pace (0.5 m/s); the gait is locked to it
      const spd = 0.5, x0 = -1.35 + t * spd;
      S.ACTSIDE(ctx, IMA, { mode: "march", stride: 1.0, speed: spd, expr: "smile_closed", seed: 3 }, [x0, 0, -2.2], 1.72, 1);
      S.ACTSIDE(ctx, JACK, { mode: "march", stride: 1.0, speed: spd, expr: "smile", seed: 7 }, [x0 + 0.75, 0, -2.0], 1.75, 1);
      break;
    }
    case 4: {
      S.classPair(ctx, { jack: true, ima: true, jackExpr: u < 0.45 ? "neutral" : u < 0.75 ? "dazed" : "nervous", imaExpr: "neutral" });
      break;
    }
    case 5: {
      // Ima's face only: Jack's card sat 1.7 m nearer the lens and filled the bottom of her close-up
      S.classPair(ctx, { jack: false, ima: true, imaExpr: u < 0.4 ? "neutral" : "shock" });
      break;
    }
    case 6: {
      // the teacher calls his name; Jack alone, head down, the teacher small behind him
      S.classPair(ctx, { jack: true, ima: false, jackExpr: u < 0.5 ? "dazed" : "shock" });
      break;
    }
    case 7: S.ACTSIDE(ctx, IMA, { mode: "march", speed: 1.1, expr: "neutral", seed: 3 }, [0.35, 0, -8.2 - t * 1.1], 1.72, -1, 0.2); break;
    case 8: {
      // the truth: Leo asleep in the bed, Jack standing over him, the bill waiting
      S.ACT(ctx, JACK, { mode: "stand", expr: "pained", look: 0.12, seed: 7 }, [0.72, 0, -9.15], 1.7, 0.22);
      break;
    }
    case 9: break;
    case 10: {
      S.wardClose(ctx);
      // Leo sits up in the bed, small and tired but smiling; the blanket tucks him in at the chest
      S.ACT(ctx, LEO, { mode: "stand", expr: u < 0.35 ? "neutral" : "smile_closed", look: 0.08, seed: 9 }, [-1.05, 0.40, -8.15], 1.02, 0);
      break;
    }
    case 11: {
      // Jack lifting the photo of his mum into the lamplight
      S.ACT(ctx, JACK, { mode: "stand", expr: "pained", look: 0.05, seed: 7 }, [-0.6, 0, -3.9], 1.72, 0.24);
      break;
    }
    case 12: {
      // Jack walks out of the shop, empty-handed, into the night: from screen right to left, right past the lens
      const xj = 3.15 - t * 1.02;
      S.ACTSIDE(ctx, JACK, { mode: "march", speed: 1.02, expr: "pained", seed: 7 }, [xj, 0, -1.4], 1.76, -1, 0.26);
      // a passer-by crossing the far street behind him (life keeps going, nobody notices him)
      const xp = -4.4 + t * 1.25;
      S.ACTSIDE(ctx, CROWD[1], { mode: "march", speed: 1.25, expr: "neutral", seed: 21 }, [xp, 0, -11.4], 1.66, 1, 0.18);
      break;
    }
    case 13: {
      // he sinks onto the chair by the wall: hips on the seat, feet on the floor
      S.ACTSEATED(ctx, JACK, { expr: u < 0.55 ? "pained" : "nervous", look: -0.1, seed: 7 }, [2.17, 0, -7.3], 0.38, 1.3, 0.16);
      break;
    }
    case 14: S.shopIma(ctx); break;
    case 15: break;
    case 16: break;
    case 17: case 18: break;
  }
};

// canvas pool: reuse buffers across frames (each 2K canvas is ~15 MB; allocating 3 per frame OOMs the box)
const pool: Record<string, any[]> = {};
const take = (w: number, h: number) => {
  const k = `${w}x${h}`;
  (pool[k] ||= []);
  const cv = pool[k].pop() || createCanvas(w, h);
  const g: any = cv.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, w, h);
  return cv;
};
const give = (cv: any) => { const k = `${cv.width}x${cv.height}`; (pool[k] ||= []).push(cv); };
export const releaseFrame = (cv: any) => give(cv);
/** draw the finished frame into a reusable Uint8ClampedArray via putImageData-free raw read */
export const copyFrame = (cv: any, buf: Uint8Array) => {
  const g: any = cv.getContext("2d");
  const img: any = g.getImageData(0, 0, cv.width, cv.height);
  buf.set(img.data);
  return buf;
};

/** where the hero's face is on screen in this shot (metres -> px through the same projection) */
const recordAnchors = (id: number, t: number, ctx: S.Ctx) => {
  ANCHORS = [];
  if (!ctx || !ctx.px) return;
  const P = ctx.px;
  switch (id) {
    case 1: case 2: break;
    case 3: { note(P, [-1.1 + t * 0.22, 0, -2.2]); note(P, [-0.35 + t * 0.22, 0, -2.0]); break; }
    case 4: note(P, [-1.72, 0, -4.12], 1.6); note(P, [1.5, 0, -4.12], 1.62); break;
    case 5: note(P, [-1.72, 0, -4.12], 1.6); break;
    case 6: note(P, [1.5, 0, -4.12], 1.62); break;
    case 7: note(P, [0.35, 0, -8.2 - t * 1.1]); break;
    case 8: note(P, [-0.7, 0, -8.7], 1.2); break;
    case 9: note(P, [-0.1, 0, -5.6], 1.7); break;
    case 10: note(P, [-1.2, 0, -8.6], 0.95); break;
    case 11: note(P, [-0.6, 0, -3.9]); break;
    case 12: note(P, [3.9, 0, -3.0 + t * 1.05]); break;
    case 13: note(P, [1.75, 0, -6.0], 1.45); break;
    case 14: note(P, [-0.35, 0, -4.4], 1.65); break;
    case 15: break;
    case 16: note(P, [-0.52, 0, -13.5], 1.5); note(P, [0.52, 0, -13.4], 1.5); break;
    case 17: case 18: note(P, [-0.52, 0, -13.5], 1.5); note(P, [0.52, 0, -13.4], 1.5); break;
  }
};

/** a warm halo + sparkle on the hero's face every 2nd beat, and a starburst on punch words */
const faceHalo = (g: any, f: number, W2: number, H2: number) => {
  if (!ANCHORS.length) return;
  const b = Math.floor((f / 30 - 0.415) / (60 / 94));
  const since = f / 30 - 0.415 - b * (60 / 94);
  const every = b % 2 === 0 && since < 0.34;
  const a = every ? (1 - since / 0.34) ** 2 : 0;
  const p = punchAt(f);
  if (a < 0.02 && p < 0.05) return;
  const k = H2 / 2560;
  for (const an of ANCHORS.slice(0, 2)) {
    const r = Math.max(6, an.s * 0.42);
    if (a > 0.02) {
      g.save();
      g.globalCompositeOperation = "screen";
      const gr = g.createRadialGradient(an.x, an.y, r * 0.15, an.x, an.y, r);
      gr.addColorStop(0, `rgba(255,236,190,${0.30 * a})`);
      gr.addColorStop(0.6, `rgba(255,196,110,${0.14 * a})`);
      gr.addColorStop(1, "rgba(255,196,110,0)");
      g.fillStyle = gr;
      g.fillRect(an.x - r, an.y - r, r * 2, r * 2);
      g.restore();
    }
  }
};

export const renderFrame = (f: number, o: FrameOpts) => {
  const W2 = o.W, H2 = o.H;
  const canvas = take(W2, H2);
  const g: any = canvas.getContext("2d");
  const layers = layersAt(f);
  if (layers.length === 1) {
    const id = layers[0].id;
    const s = SHOTS[id - 1];
    const tf = (f - s.a) / FPS;
    const ctx = buildShot(id, tf, W2, H2);
    poseShot(id, tf, ctx);
    recordAnchors(id, tf, ctx);
    drawBackFx(g, f, W2, H2, s.light);
    g.save();
    applyCam(g, camFx(f, W2, H2), W2, H2);
    drawScene(g, ctx.scene);
    g.restore();
  } else {
    for (const { id, alpha } of layers) {
      const s = SHOTS[id - 1];
      const tf = (f - s.a) / FPS;
      const ctx = buildShot(id, tf, W2, H2);
      poseShot(id, tf, ctx);
      recordAnchors(id, tf, ctx);
      const layer: any = take(W2, H2);
      const lg: any = layer.getContext("2d");
      drawBackFx(lg, f, W2, H2, s.light);
      lg.save();
      applyCam(lg, camFx(f, W2, H2), W2, H2);
      drawScene(lg, ctx.scene);
      lg.restore();
      g.globalAlpha = Math.max(0, Math.min(1, alpha));
      g.drawImage(layer, 0, 0);
      g.globalAlpha = 1;
      give(layer);
    }
  }
  const s0 = SHOTS[layers[layers.length - 1].id - 1];
  grade(g, W2, H2, {
    sat: 1.12, contrast: 1.06, vignette: 0.3,
    warm: s0.light === "golden" ? "rgba(255,190,110,0.12)" : s0.light === "dusk" ? "rgba(120,130,220,0.08)" : "rgba(255,214,150,0.06)",
  });
  // ---- dopamine loop post chain: punch grade -> bloom -> flash -> streak overlay
  punchGrade(g, W2, H2, f);
  // depth band centred on the hero's face (falls back to the optical centre)
  const fy = ANCHORS.length ? ANCHORS[0].y : H2 * 0.5;
  depthPass(g, W2, H2, fy, FX_DEPTH);
  faceHalo(g, f, W2, H2);
  bloom(g, canvas, W2, H2, BLOOM_BY_SET[s0.set] ?? 0.34);
  drawFrontFx(g, f, W2, H2, s0.light);
  flash(g, W2, H2, f);
  return canvas;
};
