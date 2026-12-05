// Per-set builders. Stage convention: the camera sits at +z looking toward -z.
// Actors stand on y=0 about 3.4-4.2 m in front of the camera, backdrops are 7-14 m away.
import { V3, clamp01, smooth, glide } from "./util";
import * as P2 from "./paint2";
import { createCanvas } from "@napi-rs/canvas";
import { Scene, makePx, box } from "./world";
import { house, PAL, groundTiles, wardRoom, bed, bedX } from "./kit";
import { sky, backdrop } from "./engine";
import { toonCard, toonSide, cardAt, headCard } from "./cards";
import { IMA, JACK, LEO, TEACHER, CROWD, KEEPER } from "./cast";

// textures are 512px canvases: building the full set costs ~1 s, so memoise it once per process
let TXC: any = null;
const TX = () => (TXC ||= P2.textures());

export type Ctx = { scene: Scene; px: any; W: number; H: number };
export type Actor = { scene: Scene; px: any };

const mk = (W: number, H: number, cam: any, light: string, back: (g: any, W: number, H: number) => void): Ctx => {
  const scene: Scene = { cam, light, items: [], W, H, back };
  const px: any = makePx(scene);
  return { scene, px, W, H };
};

const ground = (px: any, col: string, x0 = -30, z0 = -30, x1 = 30, z1 = 30) => {
  px.quad([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], null, 1, "mid", 0);
  (px.scene.items[px.scene.items.length - 1] as any).face.col = col;
  (px.scene.items[px.scene.items.length - 1] as any).face.tex = null;
};

/** flat wall panel (a quad) with explicit colour */
const wall = (px: any, pts: V3[], col: string, shade: "lit" | "shade" | "mid" = "mid", edge = 1.2) => {
  px.quad(pts, null, 1, shade, edge);
  const it: any = px.scene.items[px.scene.items.length - 1];
  it.face.col = col;
};

/** soft dark ellipse on the ground under a character */
const shadowBlob = (px: any, at: V3, r = 0.42, a = 0.22) => {
  const [sx, sy, z] = px.pt([at[0], 0.01, at[2]]);
  if (z < 0.2) return;
  const rp = (px.proj.f / z) * r;
  px.scene.items.push({ kind: "card", depth: z - 0.02, draw: (g: any) => {
    g.save(); g.globalAlpha = a; g.fillStyle = "#2b2430";
    g.beginPath(); g.ellipse(sx, sy, rp, rp * 0.28, 0, 0, 7); g.fill(); g.restore();
  } } as any);
};

/** character facing the camera; adds a contact shadow. `h` in metres. */
export const ACT = (a: Actor, outfit: any, opts: any, at: V3, h = 1.72, shadow = 0.24) => {
  const flipped = at[0] > 0.001;
  if (shadow > 0) shadowBlob(a.px, [at[0], 0, at[2]], 0.42, shadow);
  // `out` lets a caller hang a held prop off the hand the toon reports while it draws
  return toonCard(a.px, a.scene, outfit, { light: -2.1, ...opts, facing: (flipped ? -1 : 0) as any }, at, h, { shadow, out: opts.out });
};

/** an actor sitting on a seat of height `seatTop` (m): the toon's body is lifted so the hips rest on it,
 *  and its legs are drawn bent (thighs forward, feet on the floor). */
export const ACTSEATED = (a: Actor, outfit: any, opts: any, at: V3, seatTop: number, h = 1.72, shadow = 0.2) => {
  // seated bodies sit ON the floor plane: a small round contact patch, not the standing ellipse
  if (shadow > 0) {
    const [sx, sy, z] = a.px.pt([at[0], 0.01, at[2]]);
    if (z > 0.2) {
      const rp = (a.px.proj.f / z) * 0.17;
      a.scene.items.push({ kind: "card", depth: z - 0.02, draw: (g: any) => {
        g.save(); g.globalAlpha = shadow * 0.85; g.fillStyle = "#2b2430";
        g.beginPath(); g.ellipse(sx, sy, rp, rp * 0.34, 0, 0, 7); g.fill(); g.restore();
      } } as any);
    }
  }
  return ACT(a, outfit, { ...opts, mode: "sit", seat: seatTop }, [at[0], seatTop, at[2]], h, 0);
};

/** side-view character walking (x,z on the ground).
 *  `phase` is DERIVED from how far the character has travelled (2 x stride metres per gait cycle), so the planted
 *  foot stays planted on the ground and he never skates. A caller can still force a phase for a one-off pose. */
export const ACTSIDE = (a: Actor, outfit: any, opts: any, at: V3, h = 1.75, dir: 1 | -1 = 1, shadow = 0.2) => {
  const stride = opts.stride ?? 0.85;
  // Lock the gait to the ground actually covered, so the stance foot never slides.
  // A too-slow gait reads as skating, so for brisk walks the cycle is allowed to run faster (never slower)
  // instead of stretching an impossible stride, and the step length grows a little with the speed.
  const spd = Math.abs(opts.speed ?? 0);                       // m/s supplied by the caller (ground track)
  const st = Math.min(1.05, Math.max(stride, spd > 0 ? spd / 1.65 : stride));
  const phase = opts.phase ?? ((((at[0] * dir) - at[2]) / (2 * st)) % 1 + 1) % 1;
  if (shadow > 0) shadowBlob(a.px, at, 0.42, shadow);
  return toonSide(a.px, a.scene, outfit, { light: -2.1, ...opts, stride: st, phase }, at, h, { flip: dir < 0 });
};


/** the photograph of his mother (kid's-eye art): warm paper, blue backdrop, mum in a pink dress */
const photoCard = (g: any, w: number, h: number) => {
  g.save();
  g.fillStyle = "#fdf6e4"; g.fillRect(-w / 2, -h / 2, w, h);
  g.strokeStyle = "#c9a24a"; g.lineWidth = Math.max(1, w * 0.05); g.strokeRect(-w / 2, -h / 2, w, h);
  g.fillStyle = "#b9c8d6"; g.fillRect(-w * 0.42, -h * 0.46, w * 0.84, h * 0.5);
  const cy0 = -h * 0.2;
  g.fillStyle = "#e08aa0"; g.beginPath(); g.moveTo(0, cy0 + h * 0.16); g.lineTo(-w * 0.3, cy0 + h * 0.4); g.lineTo(w * 0.3, cy0 + h * 0.4); g.closePath(); g.fill();
  g.fillStyle = "#f0c6a8"; g.beginPath(); g.arc(0, cy0, w * 0.2, 0, 7); g.fill();
  g.fillStyle = "#6b4332"; g.beginPath(); g.arc(0, cy0 - w * 0.04, w * 0.22, Math.PI * 1.02, Math.PI * 1.98); g.fill();
  g.fillStyle = "#4a3b46"; g.beginPath(); g.arc(-w * 0.06, cy0, w * 0.017, 0, 7); g.arc(w * 0.06, cy0, w * 0.017, 0, 7); g.fill();
  g.strokeStyle = "#4a3b46"; g.lineWidth = Math.max(1, w * 0.02);
  g.beginPath(); g.arc(0, cy0 + w * 0.02, w * 0.07, 0.3, Math.PI - 0.3); g.stroke();
  g.restore();
};

// ================================================================ STREET (town, day / night)
/** row houses along the street; xSide=+1 builds on the right of the street, -1 on the left */
const rowHouses = (px: any, side: 1 | -1, light: string, night: boolean) => {
  const xs = side * 8.4;
  house(px, { x: xs, z: -1.5, w: 7.2, d: 5, h: 7.4, wall: side > 0 ? PAL.ochre : PAL.wallCream, roof: PAL.roofRed, shutters: "#6a7d95", seed: side > 0 ? 6 : 2, lit: night });
  house(px, { x: xs - side * 0.4, z: 6.6, w: 7.0, d: 5, h: 8.2, wall: side > 0 ? PAL.mint : PAL.brick, roof: side > 0 ? PAL.roofBlue : PAL.roofRed, shutters: "#7d9a6b", seed: side > 0 ? 4 : 3, lit: night });
  house(px, { x: xs - side * 0.8, z: 15.2, w: 7.4, d: 5, h: 7.8, wall: PAL.wallCream, roof: PAL.roofBrown, shutters: "#8a6a4a", seed: side > 0 ? 5 : 7, lit: night });
};

/** painted sign card: dark plum board, gold lettering, jar emblem (memoised — one canvas per text pair) */
const SIGN_CACHE = new Map<string, any>();
export const SIGN = (a: string, b: string) => {
  const key = `${a}|${b}`;
  if (SIGN_CACHE.has(key)) return SIGN_CACHE.get(key);
  const cv = SIGN_MK(a, b);
  SIGN_CACHE.set(key, cv);
  return cv;
};
const SIGN_MK = (a: string, b: string) => {
  const Wc = 512, Hc = 256;
  const cv = createCanvas(Wc, Hc);
  const g: any = cv.getContext("2d");
  g.fillStyle = "#33243a"; g.fillRect(0, 0, Wc, Hc);
  g.strokeStyle = "#c9a24a"; g.lineWidth = 10; g.strokeRect(10, 10, Wc - 20, Hc - 20);
  g.fillStyle = "#9fd8f0";
  g.beginPath(); g.roundRect(Wc * 0.05, Hc * 0.36, Wc * 0.13, Hc * 0.38, 16); g.fill();
  g.strokeStyle = "#1d1720"; g.lineWidth = 7; g.stroke();
  g.fillStyle = "#6a5a72"; g.fillRect(Wc * 0.06, Hc * 0.3, Wc * 0.11, Hc * 0.08);
  g.fillStyle = "#f3d27c";
  g.font = "bold 60px Georgia";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(a, Wc * 0.55, Hc * 0.4);
  g.font = "bold 30px Georgia";
  g.fillStyle = "#d8c8a0";
  g.fillText(b, Wc * 0.55, Hc * 0.72);
  return cv;
};

const streetProps = (ctx: Ctx, light: string, night: boolean) => {
  const px = ctx.px;
  // pavements + kerbs
  box(px, [3.0, 0, -24], [4.6, 0.16, 26], { col: "#d5c6a8", shade: "lit", edge: 0.9 });
  box(px, [-4.6, 0, -24], [-3.0, 0.16, 26], { col: "#cbba9c", shade: "lit", edge: 0.9 });
  // lamps
  for (const [lx, lz] of [[3.5, -2.5], [-3.5, 3.5], [3.5, 8.5]] as any) {
    box(px, [lx - 0.05, 0, lz - 0.05], [lx + 0.05, 3.3, lz + 0.05], { col: "#2f3540", shade: "shade", edge: 0.9 });
    box(px, [lx - 0.13, 3.3, lz - 0.13], [lx + 0.13, 3.62, lz + 0.13], { col: night ? "#ffe2a0" : "#eadfc2", shade: "lit", edge: 1.1 });
    if (night) {
      const [sx, sy, z] = px.pt([lx, 3.45, lz]);
      if (z > 0.3) ctx.scene.items.push({ kind: "glow", depth: z, x: sx, y: sy, r: (px.proj.f / z) * 1.2, col: "rgba(255,196,120,ALPHA)", a: 0.5 } as any);
    }
  }
  // trees behind the left kerb
  for (const [tx, tz, s] of [[-5.4, 0.5, 1.15], [-5.2, 9.5, 1.0]] as any) {
    box(px, [tx - 0.11 * s, 0, tz - 0.11 * s], [tx + 0.11 * s, 1.7 * s, tz + 0.11 * s], { col: "#6b4a30", shade: "mid", edge: 1 });
    const [sx, sy, z] = px.pt([tx, 2.4 * s, tz]);
    if (z > 0.3) {
      const r = (px.proj.f / z) * 1.0 * s;
      ctx.scene.items.push({ kind: "card", depth: z, draw: (g: any) => {
        g.save();
        const blob = (dx: number, dy: number, rr: number, c: string) => {
          g.beginPath(); g.ellipse(sx + dx, sy + dy, rr, rr * 0.92, 0, 0, 7);
          g.fillStyle = c; g.fill(); g.lineWidth = Math.max(1.2, rr * 0.05); g.strokeStyle = "#22331f"; g.stroke();
        };
        blob(-r * 0.32, r * 0.06, r * 0.62, "#3f7a3e");
        blob(r * 0.3, -r * 0.1, r * 0.58, "#5a9b4a");
        blob(-r * 0.04, -r * 0.4, r * 0.5, "#7fba5c");
        g.restore();
      } } as any);
    }
  }
};

/** the shop building on the right, with its door and the hanging sign */
const shopFront = (ctx: Ctx, light: string, night: boolean) => {
  const px = ctx.px;
  house(px, { x: 8.2, z: -0.6, w: 7.6, d: 5.2, h: 7.8, wall: PAL.ochre, roof: PAL.roofRed, shop: true, awning: PAL.teal, seed: 6, lit: !night });
  // hanging sign, on the wall plane, right of the door
  const cv = SIGN("MEMORIES", "BUY & SELL");
  const zf = 2.0; // shop front plane (z=-0.6 + d/2 = 2.0)
  cardAt(px, ctx.scene, [9.6, 4.55, zf + 0.12], 1.6, 0.8, (g: any, w: number, h: number) => {
    g.drawImage(cv, -w * 0.5, -h * 0.5, w, h);
  });
  // bracket
  box(px, [9.05, 4.95, zf + 0.05], [9.15, 5.05, zf + 0.95], { col: "#3b2a2a", shade: "shade", edge: 0.8 });
};

export const setStreet = (W: number, H: number, cam: any, light: string, o: { night?: boolean } = {}): Ctx => {
  const night = !!o.night;
  const ctx = mk(W, H, cam, light, (g, W, H) => {
    const hz = sky(g, W, H, light as any, cam, { seed: 7, clouds: night ? 2 : 4, sun: !night });
    backdrop(g, W, H, hz, night ? "#4d4a6a" : "#cfd9c2", 9, 1.3);
  });
  const px = ctx.px;
  // cobbled square; the shop row stands across the top of the frame (portrait: facades front-on)
  groundTiles(px, -22, -6, 22, 26, 0, TX().cobble, 3.4, "mid");
  // pavement strip in front of the shop row
  box(px, [-11, 0, -6.0], [11, 0.17, -3.6], { col: "#d5c6a8", shade: "lit", edge: 0.9 });
  // the row: neighbours left and right, THE MEMORY SHOP dead centre
  house(px, { x: -8.9, z: -8.4, w: 7.6, d: 5, h: 7.2, wall: PAL.wallCream, roof: PAL.roofBrown, shutters: "#7d9a6b", seed: 2, lit: night });
  house(px, { x: 8.9, z: -8.4, w: 7.6, d: 5, h: 7.6, wall: PAL.mint, roof: PAL.roofBlue, shutters: "#6a7d95", seed: 4, lit: night });
  house(px, { x: -17.0, z: -9.4, w: 7.4, d: 5, h: 8.0, wall: PAL.brick, roof: PAL.roofRed, shutters: "#5c6f8a", seed: 3, lit: night });
  house(px, { x: 17.0, z: -9.4, w: 7.4, d: 5, h: 7.8, wall: PAL.wallCream, roof: PAL.roofRed, shutters: "#8a6a4a", seed: 5, lit: night });
  house(px, { x: 0, z: -8.6, w: 8.6, d: 5.2, h: 7.4, wall: PAL.ochre, roof: PAL.roofRed, shop: true, awning: PAL.teal, seed: 6, lit: !night });
  // hanging sign with the jar, on the shop's own board (drawn last so it sits on the board)
  const cv = SIGN("MEMORIES", night ? "OPEN LATE" : "BUY & SELL");
  cardAt(px, ctx.scene, [1.71, 3.72, -5.84], 2.92, 0.67, (g: any, w: number, h: number) => {
    g.drawImage(cv, -w * 0.5, -h, w, h);
  });
  // bracket over the board
  box(px, [0.32, 3.9, -5.95], [0.38, 3.96, -5.25], { col: "#3b2a2a", shade: "shade", edge: 0.8 });
  // lamps on the square, closer to camera so they frame the shot
  for (const [lx, lz] of [[-3.4, 2.2], [3.5, -1.2], [-3.6, 10.0]] as any) {
    box(px, [lx - 0.06, 0, lz - 0.06], [lx + 0.06, 3.6, lz + 0.06], { col: "#2f3540", shade: "shade", edge: 0.9 });
    box(px, [lx - 0.14, 3.6, lz - 0.14], [lx + 0.14, 3.95, lz + 0.14], { col: night ? "#ffe2a0" : "#eadfc2", shade: "lit", edge: 1.1 });
    const [sx, sy, z] = px.pt([lx, 3.77, lz]);
    if (night && z > 0.3) ctx.scene.items.push({ kind: "glow", depth: z, x: sx, y: sy, r: (px.proj.f / z) * 1.1, col: "rgba(255,196,120,ALPHA)", a: 0.5 } as any);
  }
  // trees at the far edges
  for (const [tx, tz, sc] of [[-6.2, -2.0, 1.1], [6.3, -2.4, 1.0]] as any) {
    box(px, [tx - 0.1 * sc, 0, tz - 0.1 * sc], [tx + 0.1 * sc, 1.7 * sc, tz + 0.1 * sc], { col: "#6b4a30", shade: "mid", edge: 1 });
    const [sx, sy, z] = px.pt([tx, 2.35 * sc, tz]);
    if (z > 0.3) {
      const r = (px.proj.f / z) * 0.95 * sc;
      ctx.scene.items.push({ kind: "card", depth: z, draw: (g: any) => {
        g.save();
        const blob = (dx: number, dy: number, rr: number, c: string) => { g.beginPath(); g.ellipse(sx + dx, sy + dy, rr, rr * 0.92, 0, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = Math.max(1.2, rr * 0.05); g.strokeStyle = "#22331f"; g.stroke(); };
        blob(-r * 0.32, r * 0.06, r * 0.62, "#3f7a3e"); blob(r * 0.3, -r * 0.1, r * 0.58, "#5a9b4a"); blob(-r * 0.04, -r * 0.4, r * 0.5, "#7fba5c");
        g.restore();
      } } as any);
    }
  }
  return ctx;
};



/** street_walk: the two friends on the square, seen chest-up, walking in together */
export const setStreetWalk = (W: number, H: number, cam: any, light: string): Ctx => {
  const ctx = setStreet(W, H, cam, light);
  return ctx;
};

// ================================================================ STREET, night after the shop visit
export const setStreetNight = (W: number, H: number, cam: any, light: string): Ctx => setStreet(W, H, cam, light, { night: true });

// ================================================================ CLASSROOM
export const setClass = (W: number, H: number, cam: any, light: string, o: { t: number }): Ctx => {
  const ctx = mk(W, H, cam, light, (g, W, H) => {
    g.fillStyle = "#d8c6a4"; g.fillRect(0, 0, W, H);
  });
  const px = ctx.px;
  // plank floor + back wall at 10 m
  groundTiles(px, -9, -11, 9, 5, 0, TX().planks, 1.6, "mid");
  wall(px, [[-9, 0, -11], [9, 0, -11], [9, 5.4, -11], [-9, 5.4, -11]], "#e6d3b4", "mid", 1.4);
  // wainscot
  wall(px, [[-9, 0, -10.96], [9, 0, -10.96], [9, 1.15, -10.96], [-9, 1.15, -10.96]], "#8fa08a", "shade", 1.1);
  // blackboard + frame + chalk
  wall(px, [[-3.4, 1.5, -10.9], [3.4, 1.5, -10.9], [3.4, 3.9, -10.9], [-3.4, 3.9, -10.9]], "#7a5232", "lit", 1.4);
  wall(px, [[-3.28, 1.58, -10.86], [3.28, 1.58, -10.86], [3.28, 3.82, -10.86], [-3.28, 3.82, -10.86]], "#31493f", "mid", 1);
  for (let i = 0; i < 6; i++) {
    const x0 = -2.7 + i * 0.9, y0 = 2.3 + (i % 3) * 0.4;
    wall(px, [[x0, y0, -10.84], [x0 + 0.5, y0, -10.84], [x0 + 0.5, y0 + 0.05, -10.84], [x0, y0 + 0.05, -10.84]], "rgba(238,244,232,0.55)", "lit", 0);
  }
  // chalk ledge
  box(px, [-3.4, 1.42, -10.95], [3.4, 1.5, -10.75], { col: "#8a5a34", shade: "mid", edge: 1 });
  // window on the right of the back wall (cool light)
  wall(px, [[4.6, 1.4, -10.88], [7.4, 1.4, -10.88], [7.4, 3.8, -10.88], [4.6, 3.8, -10.88]], PAL.frame, "lit", 1.3);
  wall(px, [[4.72, 1.52, -10.84], [7.28, 1.52, -10.84], [7.28, 3.68, -10.84], [4.72, 3.68, -10.84]], "#a9d2ef", "lit", 1);
  // light pool from the window
  wall(px, [[3.6, 0.02, -8.6], [7.8, 0.02, -9.0], [8.4, 0.02, -4.6], [4.2, 0.02, -4.2]], "rgba(255,246,200,0.26)", "lit", 0);
  // map on the wall + clock
  wall(px, [[-8.1, 1.9, -10.86], [-4.9, 1.9, -10.86], [-4.9, 3.7, -10.86], [-8.1, 3.7, -10.86]], "#efe6cf", "lit", 1.2);
  wall(px, [[-7.8, 2.15, -10.82], [-5.2, 2.15, -10.82], [-5.2, 3.45, -10.82], [-7.8, 3.45, -10.82]], "#a9c7a4", "mid", 0.9);
  wall(px, [[-2.4, 3.98, -10.84], [-1.6, 3.98, -10.84], [-1.6, 4.5, -10.84], [-2.4, 4.5, -10.84]], "#f7efdc", "lit", 1.1);
  // desks: two rows of three, seen from behind the kids
  const desk = (x: number, z: number) => {
    box(px, [x - 0.62, 0.68, z - 0.34], [x + 0.62, 0.76, z + 0.34], { col: "#b07a48", shade: "lit", edge: 1.2 });
    box(px, [x - 0.55, 0, z - 0.3], [x - 0.46, 0.68, z + 0.3], { col: "#7a5232", shade: "shade", edge: 0.8 });
    box(px, [x + 0.46, 0, z - 0.3], [x + 0.55, 0.68, z + 0.3], { col: "#7a5232", shade: "shade", edge: 0.8 });
    // chair back behind the kid
    box(px, [x - 0.3, 0.0, z + 0.5], [x + 0.3, 0.95, z + 0.58], { col: "#8a5a34", shade: "mid", edge: 1 });
  };
  const spots: [number, number][] = [[-2.9, -3.55], [-1.15, -3.55], [1.02, -3.55], [2.8, -3.55], [-2.9, -6.4], [2.8, -6.4], [-1.15, -6.4], [1.02, -6.4]];
  for (const [x, z] of spots) desk(x, z);
  // classmates (backs to us) — the middle seats stay free for Jack and Ima
  // the two seats behind Jack and Ima stay empty (a classmate there stacked a second face behind theirs)
  const kids = [[-2.9, -6.4, 0], [2.8, -6.4, 1]];
  for (const [x, z, i] of kids as any) toonCard(px, ctx.scene, CROWD[i % CROWD.length], { mode: "stand", expr: "neutral", look: 0.0, seed: 40 + i }, [x, 0, z - 0.52], 1.5, { shadow: 0 });
  return ctx;
};

/** teacher by the board (separate so shots can use it) */
export const classTeacher = (ctx: Ctx, at: V3 = [-0.1, 0, -8.4]) => {
  ACT(ctx, TEACHER, { mode: "stand", expr: "stern", look: 0.15, seed: 11 }, at, 1.62, 0.2);
};

/** Jack + Ima at their desks, both facing the board (we see their backs/heads) */
export const classPair = (ctx: Ctx, o: { jack?: boolean; ima?: boolean; jackExpr?: any; imaExpr?: any; jackLook?: number } = {}) => {
  if (o.ima) ACT(ctx, IMA, { mode: "stand", expr: o.imaExpr ?? "neutral", look: 0.1, seed: 3 }, [-1.15, 0, -3.75], 1.58, 0.2);
  if (o.jack) ACT(ctx, JACK, { mode: "stand", expr: o.jackExpr ?? "neutral", look: o.jackLook ?? -0.1, seed: 7 }, [1.02, 0, -3.75], 1.56, 0.2);
};

// ================================================================ HOSPITAL CORRIDOR
export const setCorridor = (W: number, H: number, cam: any, light: string, t: number): Ctx => {
  const ctx = mk(W, H, cam, light, (g, W, H) => {
    g.fillStyle = "#4a5470"; g.fillRect(0, 0, W, H);
  });
  const px = ctx.px;
  const Z0 = -22, Z1 = 2.5, XW = 2.0, HH = 3.1;
  groundTiles(px, -XW, Z0, XW, Z1, 0, TX().tile, 1.3, "mid");
  // walls
  wall(px, [[-XW, 0, Z0], [-XW, 0, Z1], [-XW, HH, Z1], [-XW, HH, Z0]], "#b9c7c2", "shade", 1.2);
  wall(px, [[XW, 0, Z1], [XW, 0, Z0], [XW, HH, Z0], [XW, HH, Z1]], "#b9c7c2", "shade", 1.2);
  wall(px, [[-XW, HH, Z0], [XW, HH, Z0], [XW, HH, Z1], [-XW, HH, Z1]], "#cfd6d2", "mid", 1.2);
  // end wall with the ward door (lit from inside)
  wall(px, [[-XW, 0, Z0], [XW, 0, Z0], [XW, HH, Z0], [-XW, HH, Z0]], "#a7b6b2", "mid", 1.3);
  wall(px, [[-0.65, 0, Z0 + 0.04], [0.65, 0, Z0 + 0.04], [0.65, 2.3, Z0 + 0.04], [-0.65, 2.3, Z0 + 0.04]], "#f7efdc", "lit", 1.2);
  wall(px, [[-0.55, 0, Z0 + 0.06], [0.55, 0, Z0 + 0.06], [0.55, 2.2, Z0 + 0.06], [-0.55, 2.2, Z0 + 0.06]], "#ffe6ad", "lit", 1.2);
  // doors + windows down both walls
  for (let i = 0; i < 5; i++) {
    const z = -18.6 + i * 4.6;
    for (const sd of [-1, 1] as const) {
      wall(px, [[sd * XW, 0, z], [sd * XW, 0, z + 1.05], [sd * XW, 2.15, z + 1.05], [sd * XW, 2.15, z]], "#9fb0ab", "mid", 1.1);
      const [sx, sy, zz] = px.pt([sd * XW, 1.9, z + 0.52]);
      if (zz > 0.4) {
        const r = (px.proj.f / zz) * 0.5;
        ctx.scene.items.push({ kind: "card", depth: zz - 0.01, draw: (g: any) => {
          g.save(); g.globalAlpha = 0.75; g.fillStyle = "#ffe7b0";
          g.beginPath(); g.ellipse(sx, sy, r, r * 0.3, 0, 0, 7); g.fill(); g.restore();
        } } as any);
      }
    }
  }
  // ceiling lights: bright strips every 3.6 m + their glow
  for (let i = 0; i < 7; i++) {
    const z = -20.4 + i * 3.6;
    wall(px, [[-0.55, 2.98, z], [0.55, 2.98, z], [0.55, 2.98, z + 0.55], [-0.55, 2.98, z + 0.55]], "#fff3cf", "lit", 0);
    const [sx, sy, zz] = px.pt([0, 2.9, z + 0.25]);
    if (zz > 0.3) ctx.scene.items.push({ kind: "glow", depth: zz, x: sx, y: sy, r: (px.proj.f / zz) * 0.9, col: "rgba(255,240,200,ALPHA)", a: 0.33 } as any);
  }
  return ctx;
};

// ================================================================ WARD (hospital room)
export const setWard = (W: number, H: number, cam: any, light: string, o: { bill?: boolean; jack?: boolean; ima?: boolean; night?: boolean; leo?: boolean } = {}): Ctx => {
  const ctx = mk(W, H, cam, light, (g, W, H) => {
    g.fillStyle = o.night ? "#3f4864" : "#8fa2a8"; g.fillRect(0, 0, W, H);
  });
  const px = ctx.px;
  wardRoom(px, { x: 0, z: -6.4, w: 8.4, d: 8.4, h: 3.5, night: !!o.night, noFloor: true });
  // tiled floor reads better than a flat quad
  groundTiles(px, -4.2, -10.6, 4.2, 3.0, 0.004, TX().tile, 1.6, o.night ? "shade" : "mid");
  // bed across the frame; Leo's head on the near pillow, blanket over his chest
  bedX(px, -0.45, -8.6, { blanket: "#e2ecf6" });
  if (o.leo !== false) {
    headCard(px, ctx.scene, LEO, { seed: 9 }, [-1.08, 0.82, -8.55], 0.5);
    // blanket over his chest, drawn after the head so it tucks him in
    box(px, [-0.95, 0.8, -8.85], [0.55, 0.98, -8.35], { col: "#e8f0fa", shade: "lit", edge: 1.2 });
  }
  // nightstand + a jug of water and flowers
  box(px, [0.75, 0, -9.4], [1.55, 0.68, -8.65], { col: "#c8b390", shade: "mid", edge: 1.2 });
  box(px, [0.95, 0.68, -9.2], [1.2, 0.95, -8.95], { col: "#7fa8c8", shade: "mid", edge: 1 });
  // bill paper
  if (o.bill) {
    cardAt(px, ctx.scene, [1.22, 0.92, -8.9], 0.36, 0.46, (g: any, w: number, h: number) => {
      g.save(); g.fillStyle = "#fbf6e6"; g.fillRect(-w / 2, -h, w, h);
      g.strokeStyle = "#6b6b6b"; g.lineWidth = Math.max(1, w * 0.03); g.strokeRect(-w / 2, -h, w, h);
      g.strokeStyle = "#b23b3b"; g.lineWidth = Math.max(2, w * 0.06);
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-w * 0.32, -h + h * (0.28 + i * 0.16)); g.lineTo(w * 0.32, -h + h * (0.28 + i * 0.16)); g.stroke(); }
      g.restore();
    });
  }
  // a simple wooden chair: the seat plane is BEHIND the sitter's legs (else the plate covers his shins),
  // the back rises behind him and the legs carry it down to the floor
  const cz = -7.62;
  box(px, [1.72, 0.34, cz], [2.62, 0.4, -7.16], { col: "#9fb2c2", shade: "mid", edge: 1 });      // seat plate
  for (const lx of [1.76, 2.5]) box(px, [lx, 0, cz + 0.02], [lx + 0.06, 0.34, cz + 0.08], { col: "#77899a", shade: "shade", edge: 0.7 });
  for (const lx of [1.76, 2.5]) box(px, [lx, 0, -7.24], [lx + 0.06, 0.34, -7.18], { col: "#77899a", shade: "shade", edge: 0.7 });
  for (const lx of [1.74, 2.56]) box(px, [lx, 0.4, cz], [lx + 0.07, 1.1, cz + 0.07], { col: "#8fa3b2", shade: "mid", edge: 0.9 });
  box(px, [1.72, 1.02, cz], [2.63, 1.1, cz + 0.07], { col: "#adbdcb", shade: "mid", edge: 1 });
  for (const yy of [0.62, 0.82]) box(px, [1.8, yy, cz + 0.01], [2.55, yy + 0.05, cz + 0.05], { col: "#9fb2c2", shade: "mid", edge: 0.8 });
  // IV stand at the head of the bed
  box(px, [-2.75, 0, -8.85], [-2.7, 1.95, -8.8], { col: "#9aa7b5", shade: "mid", edge: 0.8 });
  box(px, [-2.86, 1.5, -8.9], [-2.6, 1.9, -8.66], { col: "#dff0ff", shade: "lit", edge: 1 });
  // Jack by the wall (worried)
  if (o.jack) ACT(ctx, JACK, { mode: "stand", expr: "pained", look: 0.1, seed: 7 }, [1.15, 0, -6.6], 1.7, 0.24);
  if (o.ima) ACT(ctx, IMA, { mode: "stand", expr: "neutral", look: -0.2, seed: 3 }, [-1.5, 0, -5.0], 1.7, 0.24);
  return ctx;
};

/** Leo close-up: the boy on the pillow, a drawing of his mother taped to the headboard */
export const wardClose = (ctx: Ctx) => {
  const px = ctx.px;
  // paper drawing on the headboard: a smiling woman drawn like a kid's sketch
  cardAt(px, ctx.scene, [-1.32, 1.48, -9.18], 0.55, 0.68, (g: any, w: number, h: number) => {
    g.save();
    g.fillStyle = "#fdf8ea"; g.fillRect(-w / 2, -h, w, h);
    g.strokeStyle = "#c9a24a"; g.lineWidth = Math.max(1, w * 0.02); g.strokeRect(-w / 2, -h, w, h);
    g.translate(0, -h * 0.52);
    g.fillStyle = "#f0c6a8"; g.strokeStyle = "#4a3b46"; g.lineWidth = Math.max(1.2, w * 0.025);
    g.beginPath(); g.arc(0, 0, w * 0.2, 0, 7); g.fill(); g.stroke();
    g.fillStyle = "#7a4a3a"; g.beginPath(); g.arc(0, -w * 0.06, w * 0.216, Math.PI * 1.02, Math.PI * 1.98); g.fill();
    g.fillStyle = "#4a3b46"; g.beginPath(); g.arc(-w * 0.06, w * 0.01, w * 0.016, 0, 7); g.arc(w * 0.06, w * 0.01, w * 0.016, 0, 7); g.fill();
    g.strokeStyle = "#4a3b46"; g.lineWidth = Math.max(1, w * 0.02);
    g.beginPath(); g.arc(0, w * 0.03, w * 0.08, 0.25, Math.PI - 0.25); g.stroke();
    g.fillStyle = "#e08aa0"; g.beginPath(); g.moveTo(0, w * 0.14); g.lineTo(-w * 0.2, w * 0.38); g.lineTo(w * 0.2, w * 0.38); g.closePath(); g.fill();
    g.restore();
  });
};

// ================================================================ SHOP INTERIOR
export const setShop = (W: number, H: number, cam: any, light: string, o: { jack?: boolean; ima?: boolean; keeper?: boolean; photo?: boolean; cake?: boolean } = {}): Ctx => {
  const ctx = mk(W, H, cam, light, (g, W, H) => {
    g.fillStyle = "#3c3242"; g.fillRect(0, 0, W, H);
  });
  const px = ctx.px;
  // room: floor + back wall of shelves + side walls
  groundTiles(px, -5.4, -12, 5.4, 2.5, 0, TX().planksDark, 1.7, "mid");
  wall(px, [[-5.4, 0, -12], [5.4, 0, -12], [5.4, 3.6, -12], [-5.4, 3.6, -12]], "#6b5a7e", "shade", 1.3);
  wall(px, [[-5.4, 0, -12], [-5.4, 0, 2.5], [-5.4, 3.6, 2.5], [-5.4, 3.6, -12]], "#8d7ba2", "mid", 1.2);
  wall(px, [[5.4, 0, 2.5], [5.4, 0, -12], [5.4, 3.6, -12], [5.4, 3.6, 2.5]], "#8d7ba2", "mid", 1.2);
  wall(px, [[-5.4, 3.6, -12], [5.4, 3.6, -12], [5.4, 3.6, 2.5], [-5.4, 3.6, 2.5]], "#6a5a7a", "mid", 1);
  // shelves on the back wall, each with rows of glowing memory jars
  const jarCols = ["#a8d8f0", "#f0c0d8", "#c8e8b0", "#f5dca0", "#b9a8f0", "#9fe0d8"];
  for (const sy of [0.9, 1.75, 2.6]) {
    box(px, [-3.9, sy, -11.95], [3.9, sy + 0.1, -11.35], { col: PAL.woodLight, shade: "mid", edge: 1 });
    const n = 19;
    for (let i = 0; i < n; i++) {
      const jx = -3.7 + i * 0.41;
      wall(px, [[jx, sy + 0.12, -11.6], [jx + 0.19, sy + 0.12, -11.6], [jx + 0.19, sy + 0.4, -11.6], [jx, sy + 0.4, -11.6]], jarCols[(i * 7 + Math.round(sy * 11)) % 6], "lit", 0.9);
      wall(px, [[jx + 0.075, sy + 0.18, -11.58], [jx + 0.115, sy + 0.18, -11.58], [jx + 0.115, sy + 0.34, -11.58], [jx + 0.075, sy + 0.34, -11.58]], "rgba(255,255,255,0.75)", "lit", 0);
      wall(px, [[jx, sy + 0.4, -11.6], [jx + 0.19, sy + 0.4, -11.6], [jx + 0.19, sy + 0.46, -11.6], [jx, sy + 0.46, -11.6]], "#8a7a6a", "mid", 0.7);
    }
  }
  // counter: moved a step toward the camera so it cuts the keeper at the waist (behind it, not under his chin)
  box(px, [-2.1, 0, -5.9], [2.1, 1.0, -4.75], { col: "#8a5a34", shade: "mid", edge: 1.4 });
  box(px, [-2.2, 1.0, -6.0], [2.2, 1.12, -4.65], { col: PAL.woodLight, shade: "lit", edge: 1.3 });
  for (let i = 0; i < 6; i++) {
    const x = -2.1 + i * 0.7;
    wall(px, [[x + 0.1, 0.12, -4.73], [x + 0.13, 0.12, -4.73], [x + 0.13, 0.9, -4.73], [x + 0.1, 0.9, -4.73]], "rgba(40,20,10,0.35)", "mid", 0);
  }
  // glass bell + brass scale on the counter
  box(px, [-0.85, 1.12, -5.4], [-0.55, 1.55, -5.1], { col: "#dff0ff", shade: "lit", edge: 1.1 });
  box(px, [0.35, 1.12, -5.45], [0.85, 1.32, -5.0], { col: "#c8a860", shade: "mid", edge: 1.1 });
  // hanging lamps
  for (const lx of [-1.9, 1.9]) {
    box(px, [lx - 0.02, 2.55, -6.1], [lx + 0.02, 3.6, -6.06], { col: "#2b2230", shade: "shade", edge: 0 });
    wall(px, [[lx - 0.3, 2.55, -6.1], [lx + 0.3, 2.55, -6.1], [lx + 0.2, 2.34, -6.1], [lx - 0.2, 2.34, -6.1]], "#f7d68e", "lit", 1.1);
    const [sx, sy, z] = px.pt([lx, 2.4, -6.1]);
    if (z > 0.3) ctx.scene.items.push({ kind: "glow", depth: z, x: sx, y: sy, r: (px.proj.f / z) * 0.9, col: "rgba(255,214,140,ALPHA)", a: 0.42 } as any);
  }
  // the keeper behind the counter
  if (o.keeper) ACT(ctx, KEEPER, { mode: "stand", expr: "neutral", look: 0.0, seed: 12 }, [0.0, 0, -6.55], 1.76, 0);
  if (o.jack) {
    // the photo is drawn right after the toon (nearer depth) and hangs off the hand the toon reports
    const box: { hand: [number, number] | null } = { hand: null };
    const jr: any = toonCard(px, ctx.scene, JACK, { mode: "stand", expr: "pained", look: 0.1, seed: 7, light: -2.1, facing: -1, prop: o.photo ? "photo" : null }, [-0.6, 0, -3.9], 1.72, { shadow: 0.24, out: box });
    if (o.photo && jr) {
      const wpx = 0.26 * jr.ppm, hpx = wpx * 1.32;
      ctx.scene.items.push({ kind: "card", depth: jr.z - 0.06, draw: (g: any) => {
        const hnd = box.hand; if (!hnd) return;
        g.save(); g.translate(hnd[0], hnd[1] - hpx * 0.44); photoCard(g, wpx, hpx); g.restore();
      } } as any);
    }
  }
  if (o.ima) ACT(ctx, IMA, { mode: "stand", expr: "neutral", look: 0.2, seed: 3 }, [-0.4, 0, -3.0], 1.7, 0.26);
  return ctx;
};

/** Ima alone at the counter, the keeper waiting */
export const shopIma = (ctx: Ctx) => {
  ACT(ctx, IMA, { mode: "stand", expr: "stern", look: 0.05, seed: 3 }, [-0.55, 0, -3.7], 1.74, 0.26);
  ACT(ctx, KEEPER, { mode: "stand", expr: "neutral", look: -0.1, seed: 12 }, [0.0, 0, -6.55], 1.76, 0);
};

// ================================================================ THE BIRTHDAY CAKE MEMORY (glowing)
export const setCake = (W: number, H: number, cam: any, light: string, t: number): Ctx => {
  const ctx = mk(W, H, cam, light, (g, W, H) => {
    // warm dream interior: soft radial light
    const rad = g.createRadialGradient(W * 0.5, H * 0.52, W * 0.05, W * 0.5, H * 0.52, H * 0.62);
    rad.addColorStop(0, "#ffe9b8"); rad.addColorStop(0.55, "#e0b27a"); rad.addColorStop(1, "#4a3550");
    g.fillStyle = rad; g.fillRect(0, 0, W, H);
  });
  const px = ctx.px;
  // dark room, candles glow; a table with the birthday cake
  groundTiles(px, -6, -10, 6, 6, 0, TX().planksDark, 1.6, "shade");
  wall(px, [[-6, 0, -10], [6, 0, -10], [6, 4.2, -10], [-6, 4.2, -10]], "#4a3248", "shade", 0);
  // table
  box(px, [-1.15, 0, -5.4], [1.15, 0.92, -3.6], { col: "#7a4a34", shade: "mid", edge: 1.3 });
  box(px, [-1.25, 0.92, -5.5], [1.25, 1.02, -3.5], { col: "#e8d3ae", shade: "lit", edge: 1.2 });
  // cake: two tiers + frosting + candles
  box(px, [-0.5, 1.02, -4.85], [0.5, 1.42, -4.05], { col: "#f2d7a8", shade: "lit", edge: 1.2 });
  box(px, [-0.5, 1.42, -4.85], [0.5, 1.55, -4.05], { col: "#fff0dc", shade: "lit", edge: 1.2 });
  box(px, [-0.32, 1.55, -4.72], [0.32, 1.85, -4.18], { col: "#f6c6d4", shade: "lit", edge: 1.2 });
  box(px, [-0.32, 1.85, -4.72], [0.32, 1.95, -4.18], { col: "#fff3e6", shade: "lit", edge: 1.2 });
  for (let i = 0; i < 3; i++) {
    const cx0 = -0.22 + i * 0.22;
    box(px, [cx0 - 0.018, 1.95, -4.45], [cx0 + 0.018, 2.16, -4.41], { col: i % 2 ? "#a8d8f0" : "#f0c0d8", shade: "lit", edge: 0.7 });
    const [sx, sy, z] = px.pt([cx0, 2.2, -4.43]);
    if (z > 0.2) ctx.scene.items.push({ kind: "glow", depth: z, x: sx, y: sy, r: (px.proj.f / z) * 0.16, col: "rgba(255,226,150,ALPHA)", a: 0.9 } as any);
  }
  // big halo behind the cake
  const [hx, hy, hz] = px.pt([0, 1.6, -4.6]);
  if (hz > 0.2) ctx.scene.items.push({ kind: "glow", depth: hz + 3, x: hx, y: hy, r: (px.proj.f / hz) * 2.1, col: "rgba(255,214,150,ALPHA)", a: 0.5 } as any);
  // floating memory embers
  for (let i = 0; i < 16; i++) {
    const seed = i * 2.39996;
    const [sx, sy, z] = px.pt([Math.sin(seed) * 1.6, 0.7 + ((i * 0.37 + t * 0.12) % 1) * 1.9, -4.2 - Math.cos(seed) * 1.2]);
    if (z > 0.2) ctx.scene.items.push({ kind: "glow", depth: z, x: sx, y: sy, r: (px.proj.f / z) * 0.035, col: "rgba(255,236,190,ALPHA)", a: 0.5 + 0.4 * Math.sin(t * 2 + i) } as any);
  }
  // Ima watching her memory burn
  ACT(ctx, IMA, { mode: "stand", expr: "pained", look: -0.1, seed: 3 }, [-1.7, 0, -2.6], 1.74, 0.26);
  return ctx;
};

// ================================================================ HALLWAY (hospital lobby, the two girls)
export const setHallway = (W: number, H: number, cam: any, light: string, t: number): Ctx => {
  const ctx = mk(W, H, cam, light, (g, W, H) => {
    // warm lobby: the light of the window spills on the back wall
    const rad = g.createRadialGradient(W * 0.5, H * 0.42, W * 0.06, W * 0.5, H * 0.5, H * 0.75);
    rad.addColorStop(0, "#f7d9a2"); rad.addColorStop(0.6, "#c9a888"); rad.addColorStop(1, "#5a4852");
    g.fillStyle = rad; g.fillRect(0, 0, W, H);
  });
  const px = ctx.px;
  groundTiles(px, -8, -16, 8, 6, 0, TX().tileWarm, 1.4, "mid");
  wall(px, [[-8, 0, -16], [8, 0, -16], [8, 5.2, -16], [-8, 5.2, -16]], "#d9c8ae", "mid", 1.3);
  wall(px, [[-8, 0, -16], [8, 0, -16], [8, 1.2, -16], [-8, 1.2, -16]], "#9aa98f", "shade", 1.1);
  // tall window with late gold light (sits high: these shots look up at it)
  wall(px, [[-3.6, 1.0, -15.9], [3.6, 1.0, -15.9], [3.6, 3.05, -15.9], [-3.6, 3.05, -15.9]], PAL.frame, "lit", 1.4);
  wall(px, [[-3.45, 1.13, -15.86], [3.45, 1.13, -15.86], [3.45, 2.92, -15.86], [-3.45, 2.92, -15.86]], "#ffdca0", "lit", 1);
  // mullions + a transom
  for (let i = -2; i <= 2; i++) wall(px, [[i * 1.4 - 0.05, 1.13, -15.82], [i * 1.4 + 0.05, 1.13, -15.82], [i * 1.4 + 0.05, 2.92, -15.82], [i * 1.4 - 0.05, 2.92, -15.82]], PAL.frame, "lit", 0);
  wall(px, [[-3.45, 1.95, -15.82], [3.45, 1.95, -15.82], [3.45, 2.05, -15.82], [-3.45, 2.05, -15.82]], PAL.frame, "lit", 0);
  // golden light washing down the wall + a pool on the floor
  wall(px, [[-3.6, 0.02, -15.9], [3.6, 0.02, -15.9], [3.9, 2.3, -15.9], [-3.9, 2.3, -15.9]], "rgba(255,214,150,0.18)", "lit", 0);
  wall(px, [[-4.2, 0.02, -13.4], [4.2, 0.02, -13.4], [4.8, 0.02, -8.2], [-4.8, 0.02, -8.2]], "rgba(255,226,160,0.24)", "lit", 0);
  // skirting + a radiator under the window
  wall(px, [[-8, 0, -15.95], [8, 0, -15.95], [8, 0.16, -15.95], [-8, 0.16, -15.95]], "#c5b49a", "mid", 1);
  box(px, [-2.2, 0.14, -15.6], [2.2, 0.86, -15.35], { col: "#e8e2d4", shade: "mid", edge: 1 });
  // potted plant
  box(px, [5.6, 0, -10.2], [6.3, 0.7, -9.5], { col: "#b06a4a", shade: "mid", edge: 1.1 });
  const [px0, py0, pz] = px.pt([5.95, 1.5, -9.85]);
  if (pz > 0.3) {
    const r = (px.proj.f / pz) * 0.85;
    ctx.scene.items.push({ kind: "card", depth: pz, draw: (g: any) => {
      g.save();
      const bob = (dx: number, dy: number, rr: number, c: string) => { g.beginPath(); g.ellipse(px0 + dx, py0 + dy, rr, rr * 0.9, 0, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = Math.max(1.2, rr * 0.05); g.strokeStyle = "#22331f"; g.stroke(); };
      bob(-r * 0.3, 0, r * 0.6, "#3f7a3e"); bob(r * 0.28, -r * 0.12, r * 0.55, "#5a9b4a"); bob(0, -r * 0.42, r * 0.48, "#7fba5c");
      g.restore();
    } } as any);
  }
  // Ima and Jack sitting on the floor by the window, relieved, laughing
  const bob = Math.sin(t * 1.6) * 0.006;
  // sitting on the lobby floor: hips at floor level, legs folded out in front (see toon `sit`)
  ACTSEATED(ctx, IMA, { expr: "laugh", look: 0.25, seed: 3 }, [-0.46, 0, -13.55], 0, 1.6, 0.13);
  ACTSEATED(ctx, JACK, { expr: "smile", look: -0.2, seed: 7 }, [0.46, 0, -13.5 + bob], 0, 1.58, 0.13);
  return ctx;
};
