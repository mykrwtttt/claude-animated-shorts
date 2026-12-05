import { createCanvas } from "@napi-rs/canvas";
const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const hex = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const shadec = (a: string, k: number) => { const A = hex(a); return "#" + A.map((v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, "0")).join(""); };
const mottle = (g: any, w: number, h: number, seed: number, amp = 10, fine = 6) => {
  const R = rng(seed); const img = g.getImageData(0, 0, w, h); const d = img.data;
  const GW = 24, GH = Math.max(6, Math.round((24 * h) / w)); const grid: number[] = [];
  for (let i = 0; i < GW * GH; i++) grid.push((R() - 0.5) * 2 * amp);
  const sample = (x: number, y: number) => {
    const gx = (x / w) * (GW - 1), gy = (y / h) * (GH - 1);
    const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    const x1 = Math.min(GW - 1, x0 + 1), y1 = Math.min(GH - 1, y0 + 1);
    const a = grid[y0 * GW + x0], b = grid[y0 * GW + x1], c = grid[y1 * GW + x0], e = grid[y1 * GW + x1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; const v = sample(x, y) + (R() - 0.5) * fine;
    d[i] = Math.max(0, Math.min(255, d[i] + v)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + v)); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + v));
  }
  g.putImageData(img, 0, 0);
};
const cv = (w: number, h: number) => { const c = createCanvas(w, h); return c; };
export const makeBrick = (base: string, mortar: string, seed = 3, S = 512) => {
  const c = cv(S, S); const g: any = c.getContext("2d"); const R = rng(seed);
  g.fillStyle = mortar; g.fillRect(0, 0, S, S);
  const bh = S / 22, bw = S / 7;
  for (let r = 0; r < 24; r++) {
    const off = (r % 2) * bw * 0.5;
    for (let x = -bw; x < S + bw; x += bw) {
      const j = 0.88 + R() * 0.24;
      g.fillStyle = shadec(base, j);
      g.fillRect(x + off + 2, r * bh + 2, bw - 4, bh - 4);
      g.fillStyle = "rgba(255,255,255,0.09)"; g.fillRect(x + off + 2, r * bh + 2, bw - 4, 2);
    }
  }
  mottle(g, S, S, seed + 1, 7, 6);
  return c;
};
export const makeCobble = (base: string, seed = 7, S = 512) => {
  const c = cv(S, S); const g: any = c.getContext("2d"); const R = rng(seed);
  g.fillStyle = shadec(base, 0.5); g.fillRect(0, 0, S, S);
  const cw = S / 8, ch = S / 10;
  for (let r = 0; r < 12; r++) for (let k = -1; k < 9; k++) {
    const off = (r % 2) * cw * 0.5; const x = k * cw + off, y = r * ch;
    g.fillStyle = shadec(base, 0.85 + R() * 0.3);
    g.beginPath();
    const rr = Math.min(cw, ch) * 0.42;
    g.moveTo(x + 2 + rr, y + 2);
    g.arcTo(x + cw - 2, y + 2, x + cw - 2, y + ch - 2, rr);
    g.arcTo(x + cw - 2, y + ch - 2, x + 2, y + ch - 2, rr);
    g.arcTo(x + 2, y + ch - 2, x + 2, y + 2, rr);
    g.arcTo(x + 2, y + 2, x + cw - 2, y + 2, rr);
    g.closePath(); g.fill();
    g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(x + 4, y + 4, cw - 8, (ch - 8) * 0.4);
  }
  mottle(g, S, S, seed, 9, 8);
  return c;
};
export const makePlanks = (base: string, seed = 3, S = 512, vertical = false) => {
  const c = cv(S, S); const g: any = c.getContext("2d"); const R = rng(seed);
  const n = 8, ph = S / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = shadec(base, 0.9 + R() * 0.25); g.fillRect(0, i * ph, S, ph - 2);
    for (let k = 0; k < 8; k++) {
      g.strokeStyle = `rgba(60,32,16,${0.05 + R() * 0.08})`; g.lineWidth = 1 + R() * 1.5; g.beginPath();
      const y0 = i * ph + 4 + R() * (ph - 8); g.moveTo(0, y0);
      for (let x = 0; x < S; x += 24) g.lineTo(x, y0 + Math.sin(x * 0.03 + k) * 2 + (R() - 0.5) * 2);
      g.stroke();
    }
    g.fillStyle = "rgba(40,22,10,0.5)"; g.fillRect(0, i * ph + ph - 2, S, 2);
  }
  mottle(g, S, S, seed + 5, 7, 5);
  if (vertical) { const c2 = cv(S, S); const g2: any = c2.getContext("2d"); g2.translate(S / 2, S / 2); g2.rotate(Math.PI / 2); g2.drawImage(c, -S / 2, -S / 2); return c2; }
  return c;
};
export const makeRoof = (base: string, seed = 4, S = 512) => {
  const c = cv(S, S); const g: any = c.getContext("2d"); const R = rng(seed);
  g.fillStyle = shadec(base, 0.65); g.fillRect(0, 0, S, S);
  const cols = 9, rows = 11, tw = S / cols, th = S / rows;
  for (let r = 0; r < rows; r++) for (let k = -1; k < cols + 1; k++) {
    const off = (r % 2) * tw * 0.5; const x = k * tw + off, y = r * th;
    g.fillStyle = shadec(base, 0.85 + R() * 0.3);
    g.beginPath(); g.moveTo(x + 1, y + th); g.lineTo(x + 1, y + th * 0.4);
    g.quadraticCurveTo(x + tw / 2, y - th * 0.18, x + tw - 1, y + th * 0.4);
    g.lineTo(x + tw - 1, y + th); g.closePath(); g.fill();
    g.strokeStyle = "rgba(60,26,18,0.4)"; g.lineWidth = 1.2; g.stroke();
  }
  mottle(g, S, S, seed + 2, 8, 6);
  return c;
};
export const makePlaster = (base: string, seed = 9, S = 512) => {
  const c = cv(S, S); const g: any = c.getContext("2d");
  g.fillStyle = base; g.fillRect(0, 0, S, S); mottle(g, S, S, seed, 6, 5); return c;
};
export const makeGrass = (base: string, seed = 33, S = 512) => {
  const c = cv(S, S); const g: any = c.getContext("2d"); const R = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2200; i++) {
    g.strokeStyle = `rgba(${(40 + R() * 60) | 0},${(90 + R() * 90) | 0},${(30 + R() * 50) | 0},${0.2 + R() * 0.3})`;
    g.lineWidth = 1 + R() * 1.4; const x = R() * S, y = R() * S;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 5, y - 3 - R() * 6); g.stroke();
  }
  mottle(g, S, S, seed + 4, 9, 7); return c;
};
export const makeTile = (base: string, seed = 44, S = 512) => {
  const c = cv(S, S); const g: any = c.getContext("2d");
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  g.strokeStyle = "rgba(90,100,105,0.35)"; g.lineWidth = 2;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo((i * S) / 8, 0); g.lineTo((i * S) / 8, S); g.stroke(); g.beginPath(); g.moveTo(0, (i * S) / 8); g.lineTo(S, (i * S) / 8); g.stroke(); }
  mottle(g, S, S, seed, 5, 4); return c;
};
let CACHE: any = null;
export const textures = () => {
  if (CACHE) return CACHE;
  CACHE = {
    cobble: makeCobble("#b8a48c", 7), cobbleDark: makeCobble("#9d8a74", 11),
    brick: makeBrick("#c8694a", "#d8c4a6", 3), brickOchre: makeBrick("#d0a35e", "#e0cea8", 8), brickBlue: makeBrick("#93a1b4", "#d0d4da", 13),
    planks: makePlanks("#8a5a34", 6), planksLight: makePlanks("#c39a63", 12), planksDark: makePlanks("#5f3c22", 18),
    roofRed: makeRoof("#b9563e", 4), roofBlue: makeRoof("#6f7f95", 10), roofBrown: makeRoof("#8d6248", 16),
    plasterCream: makePlaster("#f0dcb4", 5), plasterMint: makePlaster("#b9d3bd", 9), plasterBlue: makePlaster("#a9c3d8", 17),
    plasterPink: makePlaster("#e8b9a6", 23), plasterOchre: makePlaster("#e0b268", 29), plasterWhite: makePlaster("#f6ecd8", 31),
    grass: makeGrass("#7fae55", 33), tile: makeTile("#cfd6cf", 44), tileWarm: makeTile("#d9cdb4", 47),
  };
  return CACHE;
};
