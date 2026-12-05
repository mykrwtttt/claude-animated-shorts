// Character / prop cards drawn from toon.ts into the sorted scene (camera-facing billboards, ink-plum outlines).
import * as T from "./toon";
import { V3 } from "./math";
import { Scene, pxProj } from "./world";

/** place a toon character standing at `at` (feet on the ground) with a real-world height in metres */
export const toonCard = (
  px: pxProj, scene: Scene, o: T.Outfit, opts: Partial<T.FrontOpts>, at: V3, heightM: number,
  extra: { alpha?: number; shadow?: number; out?: { hand: [number, number] | null } } = {}
) => {
  const [sx, sy, z] = px.pt(at);
  if (z < 0.2) return null;
  const ppm = (px.proj as any).f / z;
  // the design canvas is 600 x 1000 units for a figure that occupies 0..S body units of it (bodyFront paints
  // a standing character inside about 380 x 985). Solve one uniform scale so the BODY is exactly heightM tall
  // and its feet land on the ground point, instead of stretching the whole 1000-unit canvas by height.
  const BODY_W = 380 / 600, BODY_H = 985 / 1000;
  const hh = heightM * ppm, ww = (hh * (600 / 985)) / 1.0;
  const sw = ww / 600, sh = hh / 1000;
  // For a seated pose the whole figure is lowered so the pelvis rests on the seat. Do it here, where the
  // px-per-metre scale of this particular card is known, instead of guessing inside the design canvas.
  let seatDrop = 0;
  const seatM = (opts as any)?.seat;
  if ((opts as any)?.mode === "sit" && seatM !== undefined && seatM > 0) {
    const hipAboveSoleM = 0.62;          // folded thigh, in figure heights (~1.0 for a 1.6 m kid)
    seatDrop = Math.max(0, (hipAboveSoleM - seatM) * ppm);   // pixels the figure must come down
  }
  const ox = sx - 380 * sw * 0.5, oy = sy - 985 * sh + seatDrop;
  let hand: [number, number] | null = null;
  scene.items.push({
    kind: "card", depth: z,
    draw: (g: any) => {
      g.save();
      if (extra.alpha !== undefined) g.globalAlpha = extra.alpha;
      g.translate(ox, oy);
      g.scale(sw, sh);
      const pen: any = new (T as any).Pen(g);
      const out = (T as any).bodyFront(pen, o, { light: -2.1, ...opts });
      // bodyFront works in design units (600 x 1000) inside the card: map the hand back to screen px
      if (out && out.hand) {
        hand = [ox + out.hand[0] * sw, oy + out.hand[1] * sh];
        if (extra.out) extra.out.hand = hand;   // live box: filled during draw, read by the next item
      }
      g.restore();
    },
  } as any);
  const a = extra.shadow ?? 0.36;
  if (a > 0) scene.items.push({ kind: "card", depth: z + 0.02, draw: (g: any) => {
    g.save(); g.globalAlpha = a; g.fillStyle = "#221d33";
    g.beginPath(); g.ellipse(sx, sy, ww * 0.3, Math.max(1.5, ww * 0.085), 0, 0, 7); g.fill(); g.restore();
  } } as any);
  return { hand, sx, sy, z, ppm, ww, hh };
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
