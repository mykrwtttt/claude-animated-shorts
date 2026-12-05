// Character / prop cards drawn from toon.ts into the sorted scene (camera-facing billboards, ink-plum outlines).
import * as T from "./toon";
import { V3 } from "./math";
import { Scene, pxProj } from "./world";

/** place a toon character standing at `at` (feet on the ground) with a real-world height in metres */
export const toonCard = (
  px: pxProj, scene: Scene, o: T.Outfit, opts: Partial<T.FrontOpts>, at: V3, heightM: number,
  extra: { alpha?: number; shadow?: number } = {}
) => {
  const [sx, sy, z] = px.pt(at);
  if (z < 0.2) return null;
  const ppm = (px.proj as any).f / z;
  const hh = heightM * ppm, ww = hh * 0.62;
  scene.items.push({
    kind: "card", depth: z,
    draw: (g: any) => {
      g.save();
      if (extra.alpha !== undefined) g.globalAlpha = extra.alpha;
      g.translate(sx - ww / 2, sy - hh);
      g.scale(ww / 600, hh / 1000);
      const pen: any = new (T as any).Pen(g);
      (T as any).bodyFront(pen, o, { light: -2.1, ...opts });
      g.restore();
    },
  } as any);
  // contact shadow on the ground
  const a = extra.shadow ?? 0.36;
  if (a > 0) scene.items.push({ kind: "card", depth: z + 0.02, draw: (g: any) => {
    g.save(); g.globalAlpha = a; g.fillStyle = "#221d33";
    g.beginPath(); g.ellipse(sx, sy, ww * 0.3, Math.max(1.5, ww * 0.085), 0, 0, 7); g.fill(); g.restore();
  } } as any);
  return { sx, sy, z, ppm, ww, hh };
};

/** side-view toon character (walking / facing along +x axis on screen) */
export const toonSide = (px: pxProj, scene: Scene, o: T.Outfit, opts: any, at: V3, heightM: number, extra: { alpha?: number; flip?: boolean } = {}) => {
  const [sx, sy, z] = px.pt(at);
  if (z < 0.2) return null;
  const ppm = (px.proj as any).f / z;
  const hh = heightM * ppm, ww = hh * 0.75;
  scene.items.push({ kind: "card", depth: z, draw: (g: any) => {
    g.save();
    if (extra.alpha !== undefined) g.globalAlpha = extra.alpha;
    if (extra.flip) { g.translate(sx + ww / 2, sy - hh); g.scale(-ww / 600, hh / 1000); }
    else { g.translate(sx - ww / 2, sy - hh); g.scale(ww / 600, hh / 1000); }
    const pen: any = new (T as any).Pen(g);
    (T as any).bodySide(pen, o, { light: -2.1, ...opts });
    g.restore();
  } } as any);
  return { sx, sy, z, ppm, ww, hh };
};

/** free-form card in screen space anchored to a world point (tops of the card sit at `at`) */
export const cardAt = (px: pxProj, scene: Scene, at: V3, wM: number, hM: number, draw: (g: any, w: number, h: number) => void, depthBias = 0) => {
  const [sx, sy, z] = px.pt(at);
  if (z < 0.2) return null;
  const ppm = (px.proj as any).f / z;
  const w = wM * ppm, h = hM * ppm;
  // anchor: (sx, sy) is the BOTTOM-CENTRE of the card; callbacks paint in local coords (-w/2..w/2, -h..0)
  scene.items.push({ kind: "card", depth: z + depthBias, draw: (g: any) => { g.save(); g.translate(sx, sy); draw(g, w, h); g.restore(); } });
  return { sx, sy, z, ppm, w, h };
};

/** sleeping head resting on a pillow: `at` is the pillow contact point, widthM = head width */
export const headCard = (px: pxProj, scene: Scene, o: T.Outfit, opts: { seed?: number }, at: V3, widthM: number) => {
  const [sx, sy, z] = px.pt(at);
  if (z < 0.2) return null;
  const ppm = (px.proj as any).f / z;
  const ww = widthM * ppm, hh = ww * 0.92;
  scene.items.push({ kind: "card", depth: z, draw: (g: any) => {
    g.save();
    g.translate(sx, sy);
    g.scale(ww / 600, hh / 560);
    const pen: any = new (T as any).Pen(g);
    (T as any).sleeper(pen, o, opts);
    g.restore();
  } } as any);
  return { sx, sy, z };
};
