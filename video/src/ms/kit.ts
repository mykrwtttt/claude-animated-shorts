// Town kit (flat painted blocks + painted detail quads: the reference look without texture-mapping risk).
import * as P from "./paint";
import { V3 } from "./math";
import { pxProj, box } from "./world";

export const PAL = {
  wallCream: "#f0dcb4", wallCream2: "#e8cf9f", brick: "#c8694a", brickDark: "#b0553c", ochre: "#e0b268",
  mint: "#b9d3bd", blue: "#a9c3d8", pink: "#e8b9a6", white: "#f6ecd8", stone: "#cdbfa2", stoneDark: "#b3a488",
  roofRed: "#b9563e", roofRed2: "#a3452f", roofBlue: "#6f7f95", roofBrown: "#8d6248",
  wood: "#8a5a34", woodDark: "#5f3c22", woodLight: "#c39a63", door: "#5b3b2a",
  frame: "#f7efdc", glass: "#4a5b74", glassLit: "#ffd98f", shadow: "#2a2f4a",
  teal: "#4f8f8a", cream: "#f2e6cc", gold: "#f0c060",
};

const quadC = (px: pxProj, pts: V3[], col: string, shade: "lit" | "shade" | "mid" = "mid", edge = 1) => {
  if (pts.length === 4) { px.quad(pts, null as any, 1, shade, edge); (px.scene.items[px.scene.items.length - 1] as any).face.col = col; }
  else px.tri(pts, col, shade, edge);
};

/** a rectangular wall panel in world space: origin o, right vector r (metres), up vector u (metres), w x h panel */
export const panel = (px: pxProj, o: V3, r: V3, u: V3, w: number, h: number, col: string, shade: "lit" | "shade" | "mid" = "mid", edge = 1) => {
  const p = (a: number, b: number): V3 => [o[0] + r[0] * a + u[0] * b, o[1] + r[1] * a + u[1] * b, o[2] + r[2] * a + u[2] * b];
  quadC(px, [p(0, 0), p(w, 0), p(w, h), p(0, h)], col, shade, edge);
};

export type WinStyle = "plain" | "shutter" | "arch" | "shop";

/** window on a z-facing wall at (x, cy, zw), normal +z when s=1 (front face toward the camera) */
export const winAt = (px: pxProj, x: number, cy: number, zw: number, w: number, h: number, s: number, o: { lit?: boolean; shutter?: string; frame?: string } = {}) => {
  const z = zw + 0.012 * s;
  const x0 = x - w / 2, x1 = x + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  const fr = o.frame ?? PAL.frame;
  const p = [[x0 - 0.09, y0 - 0.09, z], [x1 + 0.09, y0 - 0.09, z], [x1 + 0.09, y1 + 0.09, z], [x0 - 0.09, y1 + 0.09, z]];
  const P = (s < 0 ? [p[1], p[0], p[3], p[2]] : p).map((q) => [q[0], q[1], q[2]] as [number, number, number]);
  quadC(px, P, fr, "lit", 1.1);
  const gq = [[x0, y0, z + 0.004 * s], [x1, y0, z + 0.004 * s], [x1, y1, z + 0.004 * s], [x0, y1, z + 0.004 * s]];
  const G = (s < 0 ? [gq[1], gq[0], gq[3], gq[2]] : gq).map((q) => [q[0], q[1], q[2]] as [number, number, number]);
  quadC(px, G, o.lit ? PAL.glassLit : PAL.glass, "mid", 0.9);
  const m1 = [[x - 0.025, y0, z + 0.008 * s], [x + 0.025, y0, z + 0.008 * s], [x + 0.025, y1, z + 0.008 * s], [x - 0.025, y1, z + 0.008 * s]];
  quadC(px, (s < 0 ? [m1[1], m1[0], m1[3], m1[2]] : m1).map((q) => [q[0], q[1], q[2]] as [number, number, number]), fr, "lit", 0);
  const m2 = [[x0, cy - 0.025, z + 0.008 * s], [x1, cy - 0.025, z + 0.008 * s], [x1, cy + 0.025, z + 0.008 * s], [x0, cy + 0.025, z + 0.008 * s]];
  quadC(px, (s < 0 ? [m2[1], m2[0], m2[3], m2[2]] : m2).map((q) => [q[0], q[1], q[2]] as [number, number, number]), fr, "lit", 0);
  const sl = [[x0 - 0.16, y0 - 0.13, z + 0.01 * s], [x1 + 0.16, y0 - 0.13, z + 0.01 * s], [x1 + 0.16, y0 - 0.03, z + 0.01 * s], [x0 - 0.16, y0 - 0.03, z + 0.01 * s]];
  quadC(px, (s < 0 ? [sl[1], sl[0], sl[3], sl[2]] : sl).map((q) => [q[0], q[1], q[2]] as [number, number, number]), PAL.stone, "lit", 1);
  if (o.shutter) {
    const sw = w * 0.46;
    const a = [[x0 - 0.12 - sw, y0 - 0.05, z + 0.006 * s], [x0 - 0.12, y0 - 0.05, z + 0.006 * s], [x0 - 0.12, y1 + 0.05, z + 0.006 * s], [x0 - 0.12 - sw, y1 + 0.05, z + 0.006 * s]];
    const b = [[x1 + 0.12, y0 - 0.05, z + 0.006 * s], [x1 + 0.12 + sw, y0 - 0.05, z + 0.006 * s], [x1 + 0.12 + sw, y1 + 0.05, z + 0.006 * s], [x1 + 0.12, y1 + 0.05, z + 0.006 * s]];
    quadC(px, (s < 0 ? [a[1], a[0], a[3], a[2]] : a).map((q) => [q[0], q[1], q[2]] as [number, number, number]), o.shutter, "mid", 1);
    quadC(px, (s < 0 ? [b[1], b[0], b[3], b[2]] : b).map((q) => [q[0], q[1], q[2]] as [number, number, number]), o.shutter, "mid", 1);
  }
};

/** window on a wall facing -z at (x, z0), width w height h centred at cy */
export const win = (px: pxProj, x: number, cy: number, z0: number, w: number, h: number, o: { lit?: boolean; shutter?: string; style?: WinStyle; frame?: string } = {}) => {
  const eps = 0.012;
  const z = z0 - eps;
  const x0 = x - w / 2, x1 = x + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  const fr = o.frame ?? PAL.frame;
  // outer frame
  quadC(px, [[x0 - 0.09, y0 - 0.09, z], [x1 + 0.09, y0 - 0.09, z], [x1 + 0.09, y1 + 0.09, z], [x0 - 0.09, y1 + 0.09, z]], fr, "lit", 1.1);
  // glass
  quadC(px, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], o.lit ? PAL.glassLit : PAL.glass, "mid", 0.9);
  // reflection streak
  quadC(px, [[x0 + w * 0.1, y0 + h * 0.55, z], [x0 + w * 0.35, y0 + h * 0.55, z], [x0 + w * 0.2, y1 - h * 0.1, z], [x0 + w * 0.02, y1 - h * 0.1, z]], "rgba(255,255,255,0.18)" as any, "lit", 0);
  // mullions
  quadC(px, [[x - 0.025, y0, z], [x + 0.025, y0, z], [x + 0.025, y1, z], [x - 0.025, y1, z]], fr, "lit", 0);
  quadC(px, [[x0, cy - 0.025, z], [x1, cy - 0.025, z], [x1, cy + 0.025, z], [x0, cy + 0.025, z]], fr, "lit", 0);
  // sill
  quadC(px, [[x0 - 0.16, y0 - 0.13, z - 0.02], [x1 + 0.16, y0 - 0.13, z - 0.02], [x1 + 0.16, y0 - 0.03, z - 0.02], [x0 - 0.16, y0 - 0.03, z - 0.02]], PAL.stone, "lit", 1);
  // shutters
  if (o.shutter) {
    const sw = w * 0.46;
    quadC(px, [[x0 - 0.12 - sw, y0 - 0.05, z - 0.01], [x0 - 0.12, y0 - 0.05, z - 0.01], [x0 - 0.12, y1 + 0.05, z - 0.01], [x0 - 0.12 - sw, y1 + 0.05, z - 0.01]], o.shutter, "mid", 1);
    quadC(px, [[x1 + 0.12, y0 - 0.05, z - 0.01], [x1 + 0.12 + sw, y0 - 0.05, z - 0.01], [x1 + 0.12 + sw, y1 + 0.05, z - 0.01], [x1 + 0.12, y1 + 0.05, z - 0.01]], o.shutter, "mid", 1);
    // slats
    for (let i = 0; i < 4; i++) {
      const yy = y0 + (h / 4) * (i + 0.4);
      quadC(px, [[x0 - 0.12 - sw + 0.03, yy, z - 0.012], [x0 - 0.14, yy, z - 0.012], [x0 - 0.14, yy + 0.035, z - 0.012], [x0 - 0.12 - sw + 0.03, yy + 0.035, z - 0.012]], "rgba(0,0,0,0.12)" as any, "shade", 0);
      quadC(px, [[x1 + 0.14, yy, z - 0.012], [x1 + 0.12 + sw - 0.03, yy, z - 0.012], [x1 + 0.12 + sw - 0.03, yy + 0.035, z - 0.012], [x1 + 0.14, yy + 0.035, z - 0.012]], "rgba(0,0,0,0.12)" as any, "shade", 0);
    }
  }
};

/** brick-course lines painted over a wall (cheap painted bricks) */
export const courses = (px: pxProj, x0: number, x1: number, z0: number, y0: number, y1: number, step = 0.16, col = "rgba(120,60,40,0.22)", edge = 0.5) => {
  for (let y = y0; y < y1; y += step) {
    quadC(px, [[x0, y, z0 - 0.008], [x1, y, z0 - 0.008], [x1, y + 0.012, z0 - 0.008], [x0, y + 0.012, z0 - 0.008]], col, "mid", edge);
  }
};

export type HouseOpts = {
  x: number; z: number; w: number; d: number; h: number;
  wall: string; wall2?: string; roof?: string; roofH?: number;
  shop?: boolean; awning?: string; seed?: number; floors?: number;
  shutters?: string; sign?: "memory" | null; lit?: boolean; brick?: boolean; face?: "z+" | "z-";
};

/** Memory-town house: painted block walls, cornice, gable roof, windows with shutters, optional shop front */
export const house = (px: pxProj, o: HouseOpts) => {
  const { x, z, w, d, h } = o;
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  const wall2 = o.wall2 ?? o.wall;
  // front face: +z by default (our film cameras look from +z toward -z)
  const F = o.face === "z-" ? z0 : z1;
  const S = F === z0 ? -1 : 1;   // outward normal sign of the front face
  const win = (x: number, cy: number, zz: number, w: number, h: number, opts: any = {}) =>
    winAt(px, x, cy, zz, w, h, S, opts);
  // side walls (left/right) + far wall
  quadC(px, [[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]], wall2, "shade", 1.15);
  quadC(px, [[x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1]], wall2, "shade", 1.15);
  quadC(px, [[x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]], wall2, "shade", 1);
  // front wall (toward the camera)
  quadC(px, [[x0, 0, F], [x1, 0, F], [x1, h, F], [x0, h, F]], o.wall, "mid", 1.3);
  // plinth
  quadC(px, [[x0 - 0.02, 0, F + 0.03 * S], [x1 + 0.02, 0, F + 0.03 * S], [x1 + 0.02, 0.42, F + 0.03 * S], [x0 - 0.02, 0.42, F + 0.03 * S]], PAL.stone, "shade", 1.15);
  // cornice + eaves
  quadC(px, [[x0 - 0.14, h - 0.30, F + 0.10 * S], [x1 + 0.14, h - 0.30, F + 0.10 * S], [x1 + 0.14, h - 0.13, F + 0.10 * S], [x0 - 0.14, h - 0.13, F + 0.10 * S]], PAL.white, "lit", 1.2);
  quadC(px, [[x0 - 0.22, h - 0.12, F + 0.34 * S], [x1 + 0.22, h - 0.12, F + 0.34 * S], [x1 + 0.06, h, F + 0.34 * S], [x0 - 0.06, h, F + 0.34 * S]], PAL.stoneDark, "shade", 1.2);
  // roof: two planes + gable front
  const rh = o.roofH ?? Math.min(2.4, w * 0.34);
  const zc = (z0 + z1) / 2;
  const roof = o.roof ?? PAL.roofRed;
  // front rake (gable triangle)
  px.tri([[x0 - 0.22, h - 0.02, F + 0.3 * S], [x1 + 0.22, h - 0.02, F + 0.3 * S], [x, h + rh, F + 0.3 * S]], o.wall, "shade", 1.2);
  // roof planes
  quadC(px, [[x0 - 0.35, h - 0.05, F + 0.42 * S], [x1 + 0.35, h - 0.05, F + 0.42 * S], [x1 + 0.35, h + rh + 0.05, zc], [x0 - 0.35, h + rh + 0.05, zc]], roof, "lit", 1.25);
  // roof tile lines
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    const zline = F + 0.4 * S - ((d / 2 + 0.4) * t) * S;
    quadC(px, [[x0 - 0.3, h - 0.02 + rh * t, zline], [x1 + 0.3, h - 0.02 + rh * t, zline], [x1 + 0.3, h + 0.03 + rh * t, zline], [x0 - 0.3, h + 0.03 + rh * t, zline]], "rgba(70,30,20,0.25)" as any, "mid", 0.5);
  }
  // side roof plane
  quadC(px, [[x1 + 0.35, h - 0.05, z0 - 0.42], [x1 + 0.35, h - 0.05, z1 + 0.35], [x1 + 0.35, h + rh + 0.05, zc], [x1 + 0.35, h + rh + 0.05, zc - 0.01]], roof, "shade", 1);
  quadC(px, [[x0 - 0.35, h - 0.05, z1 + 0.35], [x0 - 0.35, h - 0.05, z0 - 0.42], [x0 - 0.35, h + rh + 0.05, zc - 0.01], [x0 - 0.35, h + rh + 0.05, zc]], roof, "shade", 1);
  // chimney
  box(px, [x1 - 1.0, h + rh - 0.2, z - 0.5], [x1 - 0.45, h + rh + 0.9, z + 0.1], { col: PAL.brickDark, shade: "mid", edge: 1.1 });
  // windows
  const floors = o.floors ?? Math.max(1, Math.floor((h - 1.9) / 1.7));
  const n = Math.max(2, Math.round(w / 2.2));
  for (let f = 0; f < floors; f++) {
    const cy = 1.65 + f * 1.72;
    if (cy + 0.55 > h - 0.5) continue;
    for (let i = 0; i < n; i++) {
      const wx = x0 + (w / n) * (i + 0.5);
      if (o.shop && f === 0) continue;
      win(wx, cy, F, 0.62, 0.98, { shutter: o.shutters, lit: false });
    }
  }
  if (o.brick) courses(px, x0 + 0.05, x1 - 0.05, F + 0.008 * S, 0.5, h - 0.4, 0.17);
  // shop front
  if (o.shop) {
    // big display window
    quadC(px, [[x - w * 0.34, 0.75, F + 0.05 * S], [x - w * 0.05, 0.75, F + 0.05 * S], [x - w * 0.05, 2.15, F + 0.05 * S], [x - w * 0.34, 2.15, F + 0.05 * S]], PAL.frame, "lit", 1.2);
    quadC(px, [[x - w * 0.32, 0.85, F + 0.06 * S], [x - w * 0.07, 0.85, F + 0.06 * S], [x - w * 0.07, 2.05, F + 0.06 * S], [x - w * 0.32, 2.05, F + 0.06 * S]], o.lit ? "#ffdf9e" : "#3f4f66", "mid", 1);
    // door
    const dx0 = x + w * 0.08, dx1 = x + w * 0.3;
    quadC(px, [[dx0 - 0.08, 0, F + 0.04 * S], [dx1 + 0.08, 0, F + 0.04 * S], [dx1 + 0.08, 2.35, F + 0.04 * S], [dx0 - 0.08, 2.35, F + 0.04 * S]], PAL.frame, "lit", 1.3);
    quadC(px, [[dx0, 0, F + 0.05 * S], [dx1, 0, F + 0.05 * S], [dx1, 2.25, F + 0.05 * S], [dx0, 2.25, F + 0.05 * S]], PAL.door, "mid", 1.2);
    quadC(px, [[dx0 + 0.12, 0.2, F + 0.07 * S], [dx1 - 0.12, 0.2, F + 0.07 * S], [dx1 - 0.12, 1.15, F + 0.07 * S], [dx0 + 0.12, 1.15, F + 0.07 * S]], "rgba(255,255,255,0.08)" as any, "lit", 0.6);
    // doorknob
    quadC(px, [[dx1 - 0.18, 0.95, F + 0.09 * S], [dx1 - 0.12, 0.95, F + 0.09 * S], [dx1 - 0.12, 1.05, F + 0.09 * S], [dx1 - 0.18, 1.05, F + 0.09 * S]], PAL.gold, "lit", 0.8);
    // striped awning
    const aw0 = x - w * 0.42, aw1 = x + w * 0.36;
    const c1 = o.awning ?? PAL.teal;
    const strips = 8;
    for (let i = 0; i < strips; i++) {
      const a = aw0 + ((aw1 - aw0) * i) / strips, b = aw0 + ((aw1 - aw0) * (i + 1)) / strips;
      const col = i % 2 ? PAL.cream : c1;
      quadC(px, [[a, 2.62, F + 0.06 * S], [b, 2.62, F + 0.06 * S], [b - 0.02, 2.24, F + 1.25 * S], [a + 0.02, 2.24, F + 1.25 * S]], col, "lit", 1.15);
    }
    // awning valance
    for (let i = 0; i < strips; i++) {
      const a = aw0 + ((aw1 - aw0) * i) / strips, b = aw0 + ((aw1 - aw0) * (i + 1)) / strips;
      const col = i % 2 ? PAL.cream : c1;
      quadC(px, [[a + 0.02, 2.24, F + 1.25 * S], [b - 0.02, 2.24, F + 1.25 * S], [b - 0.02, 2.1, F + 1.25 * S], [a + 0.02, 2.1, F + 1.25 * S]], col, "shade", 1);
    }
    // brackets
    for (const bx of [aw0 + 0.2, aw1 - 0.2]) {
      quadC(px, [[bx - 0.03, 2.62, F + 0.05 * S], [bx + 0.03, 2.62, F + 0.05 * S], [bx + 0.03, 2.62, F + 1.2 * S], [bx - 0.03, 2.62, F + 1.2 * S]], PAL.woodDark, "shade", 0.8);
    }
    // hanging sign board over the door
    quadC(px, [[x + w * 0.02, 3.05, F + 0.08 * S], [x + w * 0.36, 3.05, F + 0.08 * S], [x + w * 0.36, 3.72, F + 0.08 * S], [x + w * 0.02, 3.72, F + 0.08 * S]], "#3b2a3f", "lit", 1.5);
    quadC(px, [[x + w * 0.05, 3.12, F + 0.1 * S], [x + w * 0.33, 3.12, F + 0.1 * S], [x + w * 0.33, 3.65, F + 0.1 * S], [x + w * 0.05, 3.65, F + 0.1 * S]], "#6a4f74", "mid", 0.8);
    // shop lamp glows will be added by the scene (glow items)
  }
};

/** shop interior: counter, shelves, jar glow */
export const shopRoom = (px: pxProj, o: { x: number; z: number; w: number; d: number; h: number; warm?: boolean }) => {
  const { x, z, w, d, h } = o;
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  // floor
  quadC(px, [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], "#b58a5a", "mid", 0.9);
  for (let i = 0; i < 8; i++) {
    const zz = z0 + (d / 8) * i;
    quadC(px, [[x0, 0.005, zz], [x1, 0.005, zz], [x1, 0.005, zz + 0.02], [x0, 0.005, zz + 0.02]], "rgba(70,40,20,0.35)" as any, "mid", 0.5);
  }
  // back + side walls
  quadC(px, [[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], o.warm ? "#6f5f8a" : "#5d6f86", "shade", 1.2);
  quadC(px, [[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]], o.warm ? "#83709c" : "#6d7f96", "shade", 1.2);
  quadC(px, [[x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1]], o.warm ? "#83709c" : "#6d7f96", "shade", 1.2);
  quadC(px, [[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], "#3c3242", "shade", 0.8);
  // shelves with memory jars
  for (const sy of [1.15, 1.85, 2.55]) {
    box(px, [x0 + 0.15, sy, z0 + 0.02], [x1 - 0.15, sy + 0.09, z0 + 0.55], { col: PAL.woodLight, shade: "mid", edge: 1 });
    const n = Math.floor((w - 0.4) / 0.33);
    for (let i = 0; i < n; i++) {
      const jx = x0 + 0.32 + i * 0.33;
      const cols = ["#a8d8f0", "#f0c0d8", "#c8e8b0", "#f5dca0", "#b9a8f0", "#9fe0d8"];
      const col = cols[(i * 5 + Math.round(sy * 13)) % cols.length];
      // jar
      quadC(px, [[jx + 0.04, sy + 0.1, z0 + 0.2], [jx + 0.22, sy + 0.1, z0 + 0.2], [jx + 0.22, sy + 0.34, z0 + 0.2], [jx + 0.04, sy + 0.34, z0 + 0.2]], col, "lit", 1);
      // lid
      quadC(px, [[jx + 0.03, sy + 0.34, z0 + 0.2], [jx + 0.23, sy + 0.34, z0 + 0.2], [jx + 0.23, sy + 0.4, z0 + 0.2], [jx + 0.03, sy + 0.4, z0 + 0.2]], "#8a7a6a", "mid", 1);
      // inner glow
      quadC(px, [[jx + 0.09, sy + 0.16, z0 + 0.22], [jx + 0.17, sy + 0.16, z0 + 0.22], [jx + 0.17, sy + 0.26, z0 + 0.22], [jx + 0.09, sy + 0.26, z0 + 0.22]], "rgba(255,255,255,0.55)" as any, "lit", 0);
    }
  }
  // counter
  box(px, [x - w * 0.3, 0, z + 0.15], [x + w * 0.3, 1.02, z + 1.05], { col: PAL.wood, shade: "mid", edge: 1.3 });
  box(px, [x - w * 0.32, 1.02, z + 0.1], [x + w * 0.32, 1.13, z + 1.12], { col: PAL.woodLight, shade: "lit", edge: 1.2 });
  // counter panel lines
  for (let i = 0; i < 5; i++) {
    const xx = x - w * 0.3 + (w * 0.6 / 5) * i;
    quadC(px, [[xx, 0.12, z + 0.13], [xx + 0.025, 0.12, z + 0.13], [xx + 0.025, 0.92, z + 0.13], [xx, 0.92, z + 0.13]], "rgba(40,20,10,0.35)" as any, "mid", 0.5);
  }
  // glass bell + scale on the counter
  box(px, [x - 0.2, 1.13, z + 0.45], [x - 0.02, 1.5, z + 0.63], { col: "#dff0ff", shade: "lit", edge: 1.1 });
  box(px, [x + 0.2, 1.13, z + 0.5], [x + 0.5, 1.32, z + 0.78], { col: "#c8a860", shade: "mid", edge: 1.1 });
  // hanging lamps: glass shades (glow via scene)
  for (const lx of [x - w * 0.28, x + w * 0.28]) {
    quadC(px, [[lx - 0.16, h - 0.55, z + 0.3], [lx + 0.16, h - 0.55, z + 0.3], [lx + 0.1, h - 0.38, z + 0.3], [lx - 0.1, h - 0.38, z + 0.3]], "#f5d48a", "lit", 1.1);
  }
};

/** hospital ward room */
export const wardRoom = (px: pxProj, o: { x: number; z: number; w: number; d: number; h: number; night?: boolean; noFloor?: boolean }) => {
  const { x, z, w, d, h } = o;
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  const wall = o.night ? "#5a6f8c" : "#bcd3cf";
  if (!o.noFloor) quadC(px, [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], "#c9c3b4", "mid", 0);
  // floor tiles
  for (let i = 0; i < 6; i++) {
    const zz = z0 + (d / 6) * i;
    quadC(px, [[x0, 0.005, zz], [x1, 0.005, zz], [x1, 0.005, zz + 0.02], [x0, 0.005, zz + 0.02]], "rgba(80,90,90,0.25)" as any, "mid", 0.4);
  }
  quadC(px, [[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], wall, "shade", 1.2);
  quadC(px, [[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]], wall, "shade", 1.2);
  quadC(px, [[x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1]], wall, "shade", 1.2);
  quadC(px, [[x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]], wall, "mid", 1.2);
  quadC(px, [[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], "#8a8f96", "shade", 0.8);
  // window on the back wall
  quadC(px, [[x - 1.1, 1.6, z0 + 0.02], [x + 1.1, 1.6, z0 + 0.02], [x + 1.1, 2.9, z0 + 0.02], [x - 1.1, 2.9, z0 + 0.02]], PAL.frame, "lit", 1.2);
  quadC(px, [[x - 1.0, 1.7, z0 + 0.03], [x + 1.0, 1.7, z0 + 0.03], [x + 1.0, 2.8, z0 + 0.03], [x - 1.0, 2.8, z0 + 0.03]], o.night ? "#39456b" : "#9fc8ea", "mid", 1);
  // curtain
  quadC(px, [[x - 1.5, 1.4, z0 + 0.05], [x - 1.05, 1.4, z0 + 0.05], [x - 1.05, 3.0, z0 + 0.05], [x - 1.5, 3.0, z0 + 0.05]], "#dfe8e2", "mid", 1);
};

/** hospital bed */
export const bed = (px: pxProj, x: number, z: number, o: { turned?: boolean; blanket?: string; head?: number } = {}) => {
  const L = 2.0, Wd = 0.95;
  const y = 0.55;
  box(px, [x - Wd / 2, y + 0.1, z - L / 2], [x + Wd / 2, y + 0.28, z + L / 2], { col: o.blanket ?? "#dfe8f2", shade: "mid", edge: 1.2 });
  box(px, [x - Wd / 2 - 0.04, 0.2, z - L / 2], [x - Wd / 2 + 0.02, y + 0.1, z + L / 2], { col: "#9aa7b5", shade: "shade", edge: 1 });
  box(px, [x + Wd / 2 - 0.02, 0.2, z - L / 2], [x + Wd / 2 + 0.04, y + 0.1, z + L / 2], { col: "#9aa7b5", shade: "shade", edge: 1 });
  // headboard
  box(px, [x - Wd / 2, 0.2, z - L / 2 - 0.06], [x + Wd / 2, 1.05, z - L / 2], { col: "#aab7c4", shade: "shade", edge: 1.2 });
  // pillow
  box(px, [x - 0.34, y + 0.28, z - L / 2 + 0.06], [x + 0.34, y + 0.44, z - L / 2 + 0.5], { col: "#ffffff", shade: "lit", edge: 1.1 });
};

/** ground / floor tiled with a texture: split into texScale-metre tiles so each quad maps 1:1 */
export const groundTiles = (px: pxProj, x0: number, z0: number, x1: number, z1: number, y: number, tex: any, tile: number, shade: "lit" | "shade" | "mid" = "mid") => {
  const nx = Math.ceil((x1 - x0) / tile), nz = Math.ceil((z1 - z0) / tile);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = x0 + ((x1 - x0) * i) / nx, b = x0 + ((x1 - x0) * (i + 1)) / nx;
    const c = z0 + ((z1 - z0) * j) / nz, d = z0 + ((z1 - z0) * (j + 1)) / nz;
    px.quad([[a, y, c], [b, y, c], [b, y, d], [a, y, d]], tex, tile, ((i + j) % 2) ? (shade === "mid" ? "mid" : shade) : shade, 0, [0, 0, b - a, d - c]);
  }
};

/** hospital bed built along the x axis, headboard on the left */
export const bedX = (px: pxProj, x: number, z: number, o: { blanket?: string; len?: number } = {}) => {
  const L = o.len ?? 2.1, Wd = 1.0, y = 0.5;
  box(px, [x - L / 2, y + 0.06, z - Wd / 2], [x + L / 2, y + 0.26, z + Wd / 2], { col: o.blanket ?? "#e6eef8", shade: "mid", edge: 1.2 });
  // mattress edge + legs
  box(px, [x - L / 2, y - 0.06, z - Wd / 2], [x + L / 2, y + 0.06, z + Wd / 2], { col: "#b7c3d0", shade: "shade", edge: 1 });
  for (const lx of [x - L / 2 + 0.1, x + L / 2 - 0.1]) {
    box(px, [lx - 0.05, 0, z - Wd / 2 + 0.06], [lx + 0.05, y - 0.06, z - Wd / 2 + 0.16], { col: "#8d99a6", shade: "shade", edge: 0.8 });
    box(px, [lx - 0.05, 0, z + Wd / 2 - 0.16], [lx + 0.05, y - 0.06, z + Wd / 2 - 0.06], { col: "#8d99a6", shade: "shade", edge: 0.8 });
  }
  // headboard at the left end + footboard
  box(px, [x - L / 2 - 0.07, 0.15, z - Wd / 2], [x - L / 2, y + 0.62, z + Wd / 2], { col: "#aab7c4", shade: "shade", edge: 1.2 });
  box(px, [x + L / 2, 0.15, z - Wd / 2], [x + L / 2 + 0.06, y + 0.34, z + Wd / 2], { col: "#aab7c4", shade: "shade", edge: 1 });
  // pillow at the head end
  box(px, [x - L / 2 + 0.06, y + 0.26, z - 0.3], [x - L / 2 + 0.62, y + 0.42, z + 0.3], { col: "#ffffff", shade: "lit", edge: 1.1 });
  // folded blanket ridge
  box(px, [x + 0.05, y + 0.26, z - Wd / 2 + 0.02], [x + L / 2 - 0.05, y + 0.3, z + Wd / 2 - 0.02], { col: o.blanket ?? "#e6eef8", shade: "shade", edge: 0.8 });
};
