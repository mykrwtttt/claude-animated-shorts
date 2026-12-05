// Film render: per frame -> build scene for the active shot(s), draw, blur, grade, crossfade.
import { createCanvas } from "@napi-rs/canvas";
import { SHOTS, TOTAL, FPS, W, H, XFADE, layersAt, shotAt } from "./story";
import { clamp01 } from "./util";
import { CROWD, IMA, JACK, KEEPER } from "./cast";
import * as S from "./sets";
import { drawScene } from "./world";
import { sky, grade } from "./engine";
import { lensBlur } from "./engine";
import * as T from "./toon";

export type FrameOpts = { W: number; H: number; scale: number };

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
    case "ward": return S.setWard(W, H, C, light, {});
    case "ward_close": return S.setWard(W, H, C, light, {});
    case "ward_bill": return S.setWard(W, H, C, light, { bill: true, jack: true });
    case "shop": return S.setShop(W, H, C, light, { jack: true, keeper: true });
    case "shop_photo": return S.setShop(W, H, C, light, { jack: true, photo: true });
    case "counter_dark": return S.setShop(W, H, C, light, {});
    case "memory_cake": return S.setCake(W, H, C, light, t);
    case "hallway_meet": return S.setHallway(W, H, C, light, t);
    default: return S.setStreet(W, H, C, light);
  }
};

/** all the acting lives here, keyed by shot id (the sets build the world only) */
const poseShot = (id: number, t: number, ctx: S.Ctx) => {
  const dur = SHOTS[id - 1].b - SHOTS[id - 1].a;
  const u = clamp01(t / (dur / FPS));
  switch (id) {
    case 1: case 2: {
      // passers-by on the pavements + the far street, nobody turning into the shop
      const walkers: [number, number, number, number][] = [
        [3.75, -2.6, 1, 30], [3.7, 3.4, 1, 31], [-3.8, 1.2, -1, 32], [-3.75, 7.4, -1, 33], [1.0, -6.0, 1, 34], [-1.4, -9.0, -1, 35],
      ];
      for (const [x, z0, dir, seed] of walkers) {
        const zz = z0 + dir * (t * 0.75 + (seed % 5) * 0.6);
        if (zz > 12 || zz < -18) continue;
        S.ACTSIDE(ctx, CROWD[seed % CROWD.length], { mode: "march", phase: (t * 1.1 + seed * 0.37) % 1, expr: "neutral", seed }, [x + (dir > 0 ? 0.35 : 0), 0, zz], 1.7, dir as any);
      }
      break;
    }
    case 3: {
      // Ima and Jack walking together, slow motion, from the left to the right of frame
      const x0 = -1.1 + t * 0.22;
      S.ACTSIDE(ctx, IMA, { mode: "stroll", phase: (t * 0.9) % 1, expr: "smile_closed", seed: 3 }, [x0, 0, -2.2], 1.72, 1);
      S.ACTSIDE(ctx, JACK, { mode: "stroll", phase: (t * 0.9 + 0.45) % 1, expr: "smile", seed: 7 }, [x0 + 0.75, 0, -2.0], 1.75, 1);
      break;
    }
    case 4: {
      S.classPair(ctx, { jack: true, ima: true, jackExpr: u < 0.45 ? "neutral" : u < 0.75 ? "dazed" : "nervous", imaExpr: "neutral" });
      S.classTeacher(ctx);
      break;
    }
    case 5: {
      S.classPair(ctx, { jack: true, ima: true, imaExpr: u < 0.4 ? "neutral" : "shock", jackExpr: "dazed" });
      break;
    }
    case 6: {
      S.classPair(ctx, { jack: true, ima: true, jackExpr: u < 0.5 ? "dazed" : "shock", imaExpr: "shock" });
      S.classTeacher(ctx, [-0.1, 0, -8.4]);
      break;
    }
    case 7: S.ACTSIDE(ctx, IMA, { mode: "march", phase: (t * 1.15) % 1, expr: "neutral", seed: 3 }, [0.35, 0, -8.2 - t * 1.1], 1.72, -1, 0.2); break;
    case 8: break;
    case 9: break;
    case 10: S.wardClose(ctx); break;
    case 11: {
      // Jack lifting the photo of his mum into the lamplight
      S.ACT(ctx, JACK, { mode: "stand", expr: "pained", look: 0.05, seed: 7 }, [-0.6, 0, -3.9], 1.72, 0.24);
      break;
    }
    case 12: {
      // Jack walks out of the shop, empty-handed, into the night
      S.ACTSIDE(ctx, JACK, { mode: "march", phase: (t * 1.0) % 1, expr: "pained", seed: 7 }, [3.9, 0, -3.0 + t * 1.05], 1.74, 1, 0.24);
      break;
    }
    case 13: {
      S.ACT(ctx, JACK, { mode: "sit", expr: "pained", look: -0.1, seed: 7 }, [1.75, 0, -6.0], 1.45, 0.26);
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
    drawScene(g, ctx.scene);
  } else {
    for (const { id, alpha } of layers) {
      const s = SHOTS[id - 1];
      const tf = (f - s.a) / FPS;
      const ctx = buildShot(id, tf, W2, H2);
      poseShot(id, tf, ctx);
      const layer: any = take(W2, H2);
      const lg: any = layer.getContext("2d");
      drawScene(lg, ctx.scene);
      g.globalAlpha = Math.max(0, Math.min(1, alpha));
      g.drawImage(layer, 0, 0);
      g.globalAlpha = 1;
      give(layer);
    }
  }
  const s0 = SHOTS[layers[layers.length - 1].id - 1];
  grade(g, W2, H2, {
    sat: 1.06, contrast: 1.05, vignette: 0.3,
    warm: s0.light === "golden" ? "rgba(255,190,110,0.10)" : s0.light === "dusk" ? "rgba(120,130,220,0.08)" : "rgba(255,214,150,0.05)",
  });
  return canvas;
};
