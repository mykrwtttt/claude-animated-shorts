// CLI entry: --stills "f1,f2,.." --out dir | --frames (raw RGBA frames to stdout)
import { createCanvas } from "@napi-rs/canvas";
import { renderFrame, releaseFrame, setFxDepth } from "./film";

import { W, H, TOTAL, FPS } from "./story";
import * as fs from "fs";
import * as path from "path";

const args = process.argv.slice(2);
const get = (k: string, d = "") => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] ?? d : d; };
const scale = parseFloat(get("--scale", "1"));
if (args.includes("--flat")) setFxDepth(0);
const W2 = Math.round(W * scale), H2 = Math.round(H * scale);

if (args.includes("--stills")) {
  const out = get("--out", "out/memoryshop");
  fs.mkdirSync(out, { recursive: true });
  const frames = get("--stills").split(",").map((x) => parseInt(x, 10));
  for (const f of frames) {
    const cv = renderFrame(f, { W: W2, H: H2, scale });
    fs.writeFileSync(path.join(out, `f${String(f).padStart(5, "0")}.png`), cv.toBuffer("image/png"));
    releaseFrame(cv);
    console.error("still", f);
  }
} else if (args.includes("--frames")) {
  // raw RGBA frames, exactly W2*H2*4 bytes each, straight into ffmpeg's rawvideo pipe
  for (let f = 0; f < TOTAL; f++) {
    const cv = renderFrame(f, { W: W2, H: H2, scale });
    // canvas.data() = raw RGBA bytes straight from the native surface (getImageData leaks ~55 MB/frame here)
    const raw: Uint8Array = (cv as any).data();
    // blocking write: respects the pipe's backpressure, so the encoder paces us and memory stays flat
    fs.writeSync(1, raw);
    releaseFrame(cv);
  }
}
