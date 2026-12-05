// small texture helpers shared by the engine (rng + canvas)
import { createCanvas } from "@napi-rs/canvas";
export const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
export const canvas = (w: number, h: number) => createCanvas(w, h);
export { createCanvas };
export { textures, makeBrick, makeCobble, makePlanks, makeRoof, makePlaster, makeGrass, makeTile } from "./paint2";
