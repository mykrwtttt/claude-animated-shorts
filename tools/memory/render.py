#!/usr/bin/env python3
"""Render the memory-shop short: stills or the full film (raw RGBA frames piped into ffmpeg)."""
import argparse, json, os, subprocess, sys, time
import imageio_ffmpeg

ROOT = "/home/user/claude-animated-shorts"
FF = imageio_ffmpeg.get_ffmpeg_exe()
BUNDLE = os.path.join(ROOT, "out/memoryshop/short.cjs")

def build():
    subprocess.run(["npx", "esbuild", "src/ms/short.ts", "--bundle", "--platform=node",
                    "--external:@napi-rs/canvas", f"--outfile={BUNDLE}", "--format=cjs", "--log-level=error"],
                   cwd=os.path.join(ROOT, "video"), check=True)

def run(args):
    env = dict(os.environ, NODE_PATH=os.path.join(ROOT, "video/node_modules"))
    return subprocess.run(["node", BUNDLE] + args, cwd=ROOT, env=env)

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--stills", default="")
    ap.add_argument("--out", default="out/memoryshop")
    ap.add_argument("--video", default="")
    ap.add_argument("--scale", default="1")
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--skip-build", action="store_true")
    a = ap.parse_args()
    if not a.skip_build:
        build()
    if a.stills:
        os.makedirs(os.path.join(ROOT, a.out), exist_ok=True)
        r = run(["--stills", a.stills, "--out", a.out, "--scale", a.scale])
        sys.exit(r.returncode)
    if a.video:
        os.makedirs(os.path.dirname(os.path.join(ROOT, a.video)) or ".", exist_ok=True)
        import struct
        w, h = (1440, 2560) if a.scale == "1" else (720, 1280)
        fr = w * h * 4
        enc = [FF, "-y", "-hide_banner", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
               "-s", f"{w}x{h}", "-framerate", str(a.fps), "-i", "-",
               "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
               "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
               "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
               "-movflags", "+faststart", os.path.join(ROOT, a.video)]
        p = subprocess.Popen(enc, stdin=subprocess.PIPE)
        env = dict(os.environ, NODE_PATH=os.path.join(ROOT, "video/node_modules"))
        t0 = time.time()
        node = subprocess.Popen(["node", BUNDLE, "--frames", "--scale", a.scale], cwd=ROOT, env=env, stdout=subprocess.PIPE)
        n = 0
        while True:
            buf = node.stdout.read(fr)
            if not buf or len(buf) < fr: break
            p.stdin.write(buf)
            n += 1
            if n % 60 == 0:
                el = time.time() - t0
                print(f"{n} frames, {el:.0f}s, {n/el:.2f} fps", flush=True)
        node.wait()
        p.stdin.close(); p.wait()
        print("frames", n, "time", round(time.time() - t0, 1), "s")
