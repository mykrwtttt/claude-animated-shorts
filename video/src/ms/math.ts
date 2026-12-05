// Small camera / projection kit for the canvas renderer (the skill's three.js camera grammar, minus WebGL).
export type V3 = [number, number, number];
export const v3 = (x: number, y: number, z: number): V3 => [x, y, z];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpV = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const smooth = (x: number) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
export const smootherstep = (u: number) => { const x = clamp(u, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };

export type Cam = { pos: V3; look: V3; fov: number; roll: number };
export type Proj = {
  cam: Cam; W: number; H: number;
  ex: V3; ey: V3; ez: V3; f: number; // basis + focal px
  project: (p: V3) => [number, number, number]; // [sx, sy, depth]
  pxPerM: (p: V3) => number;             // screen px per metre at depth of p
  yaw: number;                           // facing angle of the camera in the ground plane
};
export const makeProj = (cam: Cam, W: number, H: number): Proj => {
  const ez = normalize(sub(cam.look, cam.pos));
  const up0: V3 = [0, 1, 0];
  const ex = normalize(cross(up0, ez));
  const ey = cross(ez, ex);
  const f = (H / 2) / Math.tan((cam.fov * Math.PI) / 360);
  const cx = W / 2, cy = H * 0.5;
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  const project = (p: V3): [number, number, number] => {
    const d = sub(p, cam.pos);
    const x = dot(d, ex), y = dot(d, ey), z = dot(d, ez);
    const zz = Math.max(z, 0.05);
    let sx = (x / zz) * f, sy = -(y / zz) * f;
    const rx = sx * cr - sy * sr, ry = sx * sr + sy * cr;
    return [cx + rx, cy + ry, z];
  };
  return { cam, W, H, ex, ey, ez, f, project, pxPerM: (p) => f / Math.max(0.05, dot(sub(p, cam.pos), ez)), yaw: Math.atan2(ez[0], ez[2]) };
};

/** sky gradient stops per light preset (measured reference values, see references/reports/lighting.md) */
export type Look = {
  skyTop: string; skyMid: string; skyHorizon: string; fog: string;
  sunDir: V3; lit: [number, number, number]; shade: [number, number, number];
  sunCol: string; sunGlow: string;
};
export const LOOKS: Record<string, Look> = {
  day: {
    skyTop: "#2c7fe4", skyMid: "#6fb2ee", skyHorizon: "#ece6d3", fog: "#e6e0cf",
    sunDir: [-0.52, 0.74, 0.42], lit: [1.0, 0.985, 0.94], shade: [0.56, 0.60, 0.74],
    sunCol: "#fff6e0", sunGlow: "#fff0c8",
  },
  golden: {
    skyTop: "#6a5f9e", skyMid: "#d58d78", skyHorizon: "#ffca86", fog: "#f6b47f",
    sunDir: [-0.28, 0.20, 0.94], lit: [1.0, 0.84, 0.66], shade: [0.52, 0.50, 0.72],
    sunCol: "#ffd9a0", sunGlow: "#ffb87a",
  },
  dusk: {
    skyTop: "#2a3057", skyMid: "#6a5a86", skyHorizon: "#c98a6a", fog: "#a07a72",
    sunDir: [-0.3, 0.26, 0.9], lit: [0.98, 0.86, 0.76], shade: [0.46, 0.46, 0.66],
    sunCol: "#ffd2a8", sunGlow: "#ff9e70",
  },
  rainy: {
    skyTop: "#8d97a2", skyMid: "#aab3ba", skyHorizon: "#d6d8d2", fog: "#cfd2cd",
    sunDir: [-0.55, 0.7, 0.4], lit: [0.92, 0.95, 0.98], shade: [0.60, 0.63, 0.72],
    sunCol: "#f4f7ff", sunGlow: "#eef2ff",
  },
};
