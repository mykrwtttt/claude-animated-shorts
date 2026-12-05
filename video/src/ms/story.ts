// STORY: 20 shots timed to the Drive VO word timings (out/memoryshop/voice/words.json).
// Shot ranges are converted from the aligned word times (30 fps). Every visual beat lands 0-3 f before its word.
import { V3 } from "./util";

export const FPS = 30;
export const TOTAL_T = 60.72;
export const TOTAL = Math.round(TOTAL_T * FPS); // 1822
export const W = 1440, H = 2560; // 2K vertical (skill default)

export type Light = "day" | "golden" | "dusk" | "rainy";
export type Shot = {
  id: number; a: number; b: number; set: string; light: Light; fov?: number;
  cam: (t: number) => { pos: V3; look: V3; fov?: number; roll?: number }; // t = local seconds
};

const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ease = (u: number) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };
/** push-in: camera drifts toward the look point by rate per second (skill: holds creep, 0.15-0.35 %/f) */
export const push = (pos: V3, look: V3, u: number, rate = 0.05): V3 => {
  const k = Math.exp(-rate * u);
  return [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k];
};

export const SHOTS: Shot[] = [
  // 1 hook: the square + the shop row, slow push toward the shop (0 - 2.63 s)
  { id: 1, a: 0, b: 79, set: "street", light: "day", fov: 54, cam: (t) => ({
    pos: push([0.9, 2.65, 11.6], [0.2, 2.8, -5.6], t, 0.018), look: [0.2, 2.8, -5.6], roll: 0 }) },
  // 2 "nobody goes inside": the shop front, people passing, nobody stopping (2.63 - 6.53)
  { id: 2, a: 79, b: 196, set: "street", light: "day", fov: 50, cam: (t) => ({
    pos: push([1.5, 2.0, 9.4], [1.35, 2.35, -5.6], t, 0.018), look: [1.35, 2.35, -5.6], roll: -0.012 }) },
  // 3 best friend: Ima and Jack walking together, slow motion (6.53 - 8.93)
  { id: 3, a: 196, b: 268, set: "street_walk", light: "day", fov: 46, cam: (t) => ({
    pos: push([0.2, 1.55, 5.4], [0.0, 1.45, -1.6], t, 0.022), look: [0.0, 1.45, -1.6], roll: 0.015 }) },
  // 4 classroom: the teacher asks, Jack has already forgotten (8.93 - 14.0)
  { id: 4, a: 268, b: 420, set: "class", light: "day", fov: 58, cam: (t) => ({
    pos: push([-0.07, 2.0, 0.6], [-0.07, 1.0, -3.9], t, 0.02), look: [-0.07, 1.0, -3.9], roll: -0.015 }) },
  // 5 close-up of Ima's hurt face as Jack forgets her (14.0 - 17.3)
  { id: 5, a: 420, b: 519, set: "class_ima", light: "day", fov: 42, cam: (t) => ({
    pos: push([-0.95, 1.44, -1.5], [-1.15, 1.34, -3.75], t, 0.014), look: [-1.15, 1.34, -3.75], roll: 0.02 }) },
  // 6 his own name: the teacher calls it and he does not move (17.3 - 20.3)
  { id: 6, a: 519, b: 609, set: "class_name", light: "day", fov: 41, cam: (t) => ({
    pos: push([1.0, 1.44, -1.5], [1.03, 1.32, -3.75], t, 0.014), look: [1.03, 1.32, -3.75], roll: -0.015 }) },
  // 7 the hospital corridor, a slow dolly in (20.3 - 24.0)
  { id: 7, a: 609, b: 720, set: "corridor", light: "dusk", fov: 46, cam: (t) => {
    const u = ease(t / 3.7);
    return { pos: lerp3([0.55, 1.62, -4.6], [0.3, 1.56, -6.8], u), look: [0.0, 1.45, -14.0], roll: 0.008 };
  } },
  // 8 the truth: Leo asleep, the chair where Jack sleeps, the bill (24.0 - 27.4)
  { id: 8, a: 720, b: 822, set: "ward", light: "dusk", fov: 58, cam: (t) => ({
    pos: push([0.24, 1.52, -3.7], [0.12, 0.92, -8.5], t, 0.012), look: [0.12, 0.92, -8.5], roll: -0.01 }) },
  // 9 the shop at night: Jack sells his last memories (27.4 - 30.3)
  { id: 9, a: 822, b: 909, set: "shop", light: "golden", fov: 50, cam: (t) => ({
    pos: push([1.55, 1.62, 1.7], [0.15, 1.42, -6.2], t, 0.022), look: [0.15, 1.42, -6.2], roll: 0.015 }) },
  // 10 little Leo on the bed, a drawing of mum taped by the pillow (30.3 - 34.3)
  { id: 10, a: 909, b: 1029, set: "ward_close", light: "dusk", fov: 46, cam: (t) => ({
    pos: push([-0.62, 1.22, -5.5], [-1.15, 0.86, -8.3], t, 0.012), look: [-1.15, 0.86, -8.3], roll: 0.015 }) },
  // 11 the one memory he cannot sell: the photograph of his mother (34.3 - 40.0)
  { id: 11, a: 1029, b: 1200, set: "shop_photo", light: "golden", fov: 44, cam: (t) => ({
    pos: push([1.0, 1.5, 0.1], [-0.62, 1.35, -3.9], t, 0.014), look: [-0.62, 1.35, -3.9], roll: -0.015 }) },
  // 12 empty hands: he walks out into the night (40.0 - 43.5)
  { id: 12, a: 1200, b: 1305, set: "street_night", light: "dusk", fov: 54, cam: (t) => ({
    pos: push([0.35, 1.72, 8.6], [0.1, 1.55, -5.6], t, 0.010), look: [0.1, 1.55, -5.6], roll: 0.012 }) },
  // 13 the ward at night: the bill on the nightstand, Jack sunk onto the chair (43.5 - 45.9)
  { id: 13, a: 1305, b: 1377, set: "ward_bill", light: "dusk", fov: 48, cam: (t) => ({
    pos: push([0.45, 1.34, -3.45], [1.72, 0.84, -7.05], t, 0.012), look: [1.72, 0.84, -7.05], roll: -0.012 }) },
  // 14 Ima decides at the shop counter (45.9 - 47.8)
  { id: 14, a: 1377, b: 1434, set: "counter_dark", light: "golden", fov: 46, cam: (t) => ({
    pos: push([0.3, 1.66, 0.35], [-0.45, 1.12, -3.75], t, 0.014), look: [-0.45, 1.12, -3.75], roll: 0.0 }) },
  // 15 "birthday memory": the cake memory flares (47.8 - 50.0)
  { id: 15, a: 1434, b: 1501, set: "memory_cake", light: "golden", fov: 40, cam: (t) => ({
    pos: push([0.45, 1.62, -0.15], [0.0, 1.5, -4.5], t, 0.016), look: [0.0, 1.5, -4.5], roll: 0.015 }) },
  // 16 she pays it: the two of them on the lobby floor (50.0 - 53.0)
  { id: 16, a: 1501, b: 1590, set: "hallway_meet", light: "golden", fov: 46, cam: (t) => ({
    pos: push([0.02, 1.26, -10.1], [0.0, 1.02, -13.5], t, 0.012), look: [0.0, 1.02, -13.5], roll: -0.015 }) },
  // 17 she remembers Jack: everything about him (53.0 - 58.2)
  { id: 17, a: 1590, b: 1746, set: "hallway_meet", light: "golden", fov: 46, cam: (t) => ({
    pos: push([0.0, 1.26, -10.2], [0.0, 1.02, -13.5], t, 0.009), look: [0.0, 1.02, -13.5], roll: 0.015 }) },
  // 18 final line: the two of them, at peace (58.2 - 60.72)
  { id: 18, a: 1746, b: TOTAL, set: "hallway_meet", light: "golden", fov: 44, cam: (t) => ({
    pos: push([0.0, 1.2, -10.35], [0.0, 0.99, -13.5], t, 0.008), look: [0.0, 0.99, -13.5], roll: -0.012 }) },
];

/** crossfades (frames) between shots that change place: soft 8-frame dissolves (reference: 6-8 f) */
export const XFADE: Record<number, number> = { 3: 6, 4: 8, 7: 8, 8: 8, 9: 8, 12: 8, 13: 6, 16: 8 };

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
/** which shots to draw at frame f (with alpha) */
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
