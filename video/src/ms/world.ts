// World renderer: entity soup + depth sort + painted faces with near-plane clipping, two-tone light and ink.
import { createCanvas } from "@napi-rs/canvas";
import * as P from "./paint";
import { LOOKS, V3, sub, dot, cross, normalize } from "./math";
type Look = (typeof LOOKS)[keyof typeof LOOKS];

export type Face = {
  pts: V3[];
  tex?: any; texScale?: number;
  col?: string;
  shade?: "lit" | "shade" | "mid";
  emissive?: boolean;
  edge?: number;
  uv?: number[];
  opacity?: number;
};

export type Item =
  | { kind: "face"; depth: number; face: Face }
  | { kind: "card"; depth: number; draw: (g: any) => void; shadow?: { x: number; y: number; rx: number; ry: number; a: number } }
  | { kind: "glow"; depth: number; x: number; y: number; r: number; col: string; a: number };

export type Scene = {
  cam: { pos: V3; look: V3; fov: number; roll: number };
  light: string;
  items: Item[];
  back: (g: any, W: number, H: number) => void;
  W: number;
  H: number;
};

export type pxProj = {
  proj: any;
  pt: (p: V3) => [number, number, number];
  quad: (pts: V3[], tex: any, texScale: number, shade: Face["shade"], edge: number, uv?: number[], opacity?: number) => void;
  tri: (pts: V3[], col: string, shade: Face["shade"], edge: number) => void;
  card: (depth: number, draw: (g: any) => void, shadow?: any) => void;
  glow: (depth: number, x: number, y: number, r: number, col: string, a: number) => void;
  scene: Scene;
};

export const makePx = (scene: Scene): pxProj => {
  const { cam, W, H } = scene;
  const ez = normalize(sub(cam.look, cam.pos));
  const ex = normalize(cross(ez, [0, 1, 0]));
  const ey = cross(ex, ez);
  const f = H / 2 / Math.tan((cam.fov * Math.PI) / 360);
  const cx = W / 2, cy = H / 2;
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  const proj = { ex, ey, ez, pos: cam.pos, f, W, H, cx, cy };
  const pt = (p: V3): [number, number, number] => {
    const d = sub(p, cam.pos);
    const x = dot(d, ex), y = dot(d, ey), z = dot(d, ez);
    if (z < 0.12) return [0, 0, -1];
    const sx = (x / z) * f, sy = -(y / z) * f;
    return [cx + sx * cr + sy * sr, cy - sx * sr + sy * cr, z];
  };
  const quad = (pts: V3[], tex: any, texScale: number, shade: Face["shade"], edge: number, uv?: number[], opacity = 1) => {
    scene.items.push({ kind: "face", depth: 0, face: { pts, tex, texScale, shade, edge, uv, opacity } });
  };
  const tri = (pts: V3[], col: string, shade: Face["shade"], edge: number) => {
    scene.items.push({ kind: "face", depth: 0, face: { pts, col, shade, edge } });
  };
  const card = (depth: number, draw: (g: any) => void, shadow?: any) => { scene.items.push({ kind: "card", depth, draw, shadow }); };
  const glow = (depth: number, x: number, y: number, r: number, col: string, a: number) => { scene.items.push({ kind: "glow", depth, x, y, r, col, a }); };
  return { proj, pt, quad, tri, card, glow, scene };
};

const INK = "rgba(20,16,18,0.9)";
export const shadeOf = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
};

/** perspective-correct textured quad: subdivide the quad in WORLD space, project each strip, affine-map that strip */
export const texQuadWorld = (
  g: any, tex: any, world: V3[], camPt: (p: V3) => [number, number, number], toScreen: (c: [number, number, number]) => [number, number],
  uv: number[] | undefined, tile: number
) => {
  const tw = tex.width, th = tex.height;
  const [u0, v0, u1, v1] = uv && uv.length >= 4 ? uv : [0, 0, tile, tile];
  const S = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const wrap = (x: number, m: number) => ((x % m) + m) % m;
  const N = 16;
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N;
    // strips run along the v axis (p0->p3), each strip spans u (p0->p1)
    const a0 = S(world[0], world[3], t0), a1 = S(world[0], world[3], t1);
    const b0 = S(world[1], world[2], t0), b1 = S(world[1], world[2], t1);
    const cs = [camPt(a0), camPt(b0), camPt(b1), camPt(a1)];
    if (cs.some((c) => c[2] < 0.15)) continue;
    const pts = cs.map(toScreen);
    const vv0 = v0 + (v1 - v0) * t0, vv1 = v0 + (v1 - v0) * t1;
    const su = (Math.abs(u1 - u0) * tw) / tile;   // source width in texels
    const sv = (Math.abs(vv1 - vv0) * th) / tile; // source height in texels
    const sx0 = wrap((u0 * tw) / tile, tw), sy0 = wrap((vv0 * th) / tile, th);
    const sw = Math.max(1, su), sh = Math.max(1, sv);
    g.save();
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]); g.lineTo(pts[1][0], pts[1][1]); g.lineTo(pts[2][0], pts[2][1]); g.lineTo(pts[3][0], pts[3][1]);
    g.closePath(); g.clip();
    g.transform((pts[1][0] - pts[0][0]) / sw, (pts[1][1] - pts[0][1]) / sw, (pts[3][0] - pts[0][0]) / sh, (pts[3][1] - pts[0][1]) / sh, pts[0][0], pts[0][1]);
    g.drawImage(tex, sx0, sy0, sw, sh, 0, 0, sw, sh);
    g.restore();
  }
};

export const drawScene = (g: any, scene: Scene) => {
  const { W, H, cam } = scene;
  const look = (LOOKS as any)[scene.light] as Look;
  scene.back(g, W, H);
  const ez = normalize(sub(cam.look, cam.pos));
  const ex = normalize(cross(ez, [0, 1, 0]));
  const ey = cross(ex, ez);
  const f = H / 2 / Math.tan((cam.fov * Math.PI) / 360);
  const cx = W / 2, cy = H / 2;
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  const camPt = (p: V3): [number, number, number] => {
    const d = sub(p, cam.pos);
    return [dot(d, ex), dot(d, ey), dot(d, ez)];
  };
  const toScreen = (c: [number, number, number]): [number, number] => {
    const sx = (c[0] / c[2]) * f, sy = -(c[1] / c[2]) * f;
    // roll: rotate the screen-space offset by cam.roll
    return [cx + sx * cr + sy * sr, cy - sx * sr + sy * cr];
  };
  const sunV = normalize(look.sunDir);
  // depth = distance to camera
  for (const it of scene.items) {
    if (it.kind === "face") {
      // centroid depth: large ground quads must not win by having one far corner
      let dm = 0;
      for (const p of it.face.pts) dm += dot(sub(p, cam.pos), ez);
      dm /= it.face.pts.length;
      (it as any).depth = dm;
      (it as any).skip = dm < -0.1 ? false : false;
    }
  }
  const list = scene.items.slice().sort((a, b) => (b as any).depth - (a as any).depth);
  for (const it of list) {
    if (it.kind === "face") {
      const F = it.face;
      // clip polygon against the near plane in camera space
      const cps = F.pts.map(camPt);
      const out: [number, number, number][] = [];
      for (let i = 0; i < cps.length; i++) {
        const a = cps[i], b = cps[(i + 1) % cps.length];
        const ina = a[2] > 0.18, inb = b[2] > 0.18;
        if (ina) out.push(a);
        if (ina !== inb) {
          const t = (0.18 - a[2]) / (b[2] - a[2]);
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.18]);
        }
      }
      if (out.length < 3) continue;
      const pts2 = out.map(toScreen);
      const n = normalize(cross(sub(F.pts[1], F.pts[0]), sub(F.pts[2], F.pts[0])));
      const lightDot = Math.abs(dot(n, sunV));
      g.save();
      g.beginPath();
      g.moveTo(pts2[0][0], pts2[0][1]);
      for (let i = 1; i < pts2.length; i++) g.lineTo(pts2[i][0], pts2[i][1]);
      g.closePath();
      if (F.opacity !== undefined && F.opacity < 1) g.globalAlpha = F.opacity;
      if (F.tex && out.length === 4 && cps.every((c) => c[2] > 0.15)) {
        texQuadWorld(g, F.tex, F.pts, camPt, toScreen, F.uv, F.texScale ?? 1);
        const L = look.lit;
        g.globalCompositeOperation = "multiply";
        g.fillStyle = `rgb(${Math.round(255 * Math.min(1, L[0]))},${Math.round(255 * Math.min(1, L[1]))},${Math.round(255 * Math.min(1, L[2]))})`;
        g.fill();
        g.globalCompositeOperation = "source-over";
      } else if (F.tex) {
        g.fillStyle = "#9a8b76";
        g.fill();
      } else if (F.col) {
        g.fillStyle = F.col.charAt(0) === "#" ? shadeOf(F.col, F.shade === "shade" ? 0.8 : F.shade === "mid" ? 0.92 : 1.0) : F.col;
        g.fill();
      }
      const e = F.edge ?? 1;
      if (e > 0) {
        g.lineWidth = Math.max(1.0, (H / 1920) * (2.3 * e));
        g.strokeStyle = INK;
        g.lineJoin = "round";
        g.stroke();
      }
      g.restore();
    } else if (it.kind === "card") {
      g.save();
      if ((it as any).shadow) {
        const s = (it as any).shadow;
        g.save(); g.globalAlpha = s.a; g.fillStyle = "#1d2333";
        g.beginPath(); g.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, Math.PI * 2); g.fill(); g.restore();
      }
      it.draw(g);
      g.restore();
    } else if (it.kind === "glow") {
      const gr = g.createRadialGradient(it.x, it.y, 0, it.x, it.y, it.r);
      gr.addColorStop(0, it.col.replace("ALPHA", String(it.a)));
      gr.addColorStop(1, it.col.replace("ALPHA", "0"));
      g.save(); g.globalCompositeOperation = "screen"; g.fillStyle = gr;
      g.fillRect(it.x - it.r, it.y - it.r, it.r * 2, it.r * 2);
      g.restore();
    }
  }
};

/** axis-aligned box: 6 textured/coloured faces (BACKFACE CULLED: only the 3 faces you can see) */
export const box = (
  px: pxProj & { scene: Scene },
  min: V3, max: V3,
  o: { tex?: any; texScale?: number; top?: string; side?: string; front?: string; col?: string; shade?: Face["shade"]; edge?: number } = {}
) => {
  const [x0, y0, z0] = min, [x1, y1, z1] = max;
  const tex = o.tex, ts = o.texScale ?? 1, shade = o.shade ?? "mid", edge = o.edge ?? 1;
  if (o.col) {
    const fs: [V3[], Face["shade"]][] = [
      [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], "shade"],
      [[[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], "mid"],
      [[[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], "shade"],
      [[[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], "shade"],
      [[[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], "lit"],
    ];
    for (const [p, s] of fs) { px.quad(p, null as any, 1, s, edge); (px.scene.items[px.scene.items.length - 1] as any).face.col = o.col; }
    return;
  }
  px.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], tex, ts, shade, edge, [0, 0, x1 - x0, y1 - y0]);
  px.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], tex, ts, shade, edge, [0, 0, x1 - x0, y1 - y0]);
  px.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], tex, ts, shade, edge, [0, 0, z1 - z0, y1 - y0]);
  px.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], tex, ts, shade, edge, [0, 0, z1 - z0, y1 - y0]);
  px.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], tex, ts, "lit", edge, [0, 0, x1 - x0, z1 - z0]);
};
