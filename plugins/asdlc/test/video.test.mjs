// UAT demo video: every agent action gets a red box over the element it touched,
// burned into the video with ffmpeg, so the human sees what was done where.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { boxFilter, annotateVideo, probeSize } from "../lib/video.mjs";

const hasFfmpeg = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } })();

test("boxFilter: one drawbox per action, scaled, shown around the action time", () => {
  const f = boxFilter([{ t: 2, box: { x: 10, y: 20, width: 100, height: 40 }, label: "click Save" }], { scale: 2, before: 0.3, after: 1.5 });
  assert.match(f, /drawbox=x=20:y=40:w=200:h=80:color=red/);
  assert.match(f, /enable='between\(t,1\.7,3\.5\)'/);
});

test("boxFilter: actions without a box (e.g. key presses) add nothing", () => {
  assert.equal(boxFilter([{ t: 1, label: "press Enter" }], { scale: 1 }), "null");
});

function pixel(file, t, x, y) {
  const buf = execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  const { width } = probeSize(file);
  const i = (y * width + x) * 3;
  return [buf[i], buf[i + 1], buf[i + 2]];
}

test("annotateVideo burns a red box onto the frames during the action only", { skip: !hasFfmpeg }, () => {
  const d = mkdtempSync(join(tmpdir(), "vid-"));
  const raw = join(d, "raw.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=320x240:d=4:r=10", "-pix_fmt", "yuv420p", raw]);
  const out = join(d, "demo.mp4");
  const r = annotateVideo({ input: raw, output: out, actions: [{ t: 2, box: { x: 100, y: 80, width: 60, height: 40 }, label: "click Save" }], viewportWidth: 320 });
  assert.ok(existsSync(out));
  assert.ok(existsSync(r.captions), "labels go to a caption file when drawtext is unavailable");
  const [rr, g, b] = pixel(out, 2.2, 101, 81);
  assert.ok(rr > 180 && g < 80 && b < 80, `expected red at box edge, got ${rr},${g},${b}`);
  const [r0] = pixel(out, 0.2, 101, 81);
  assert.ok(r0 < 60, "no box before the action");
});

test("step video: each action is a frame with a red box, then the result frame", { skip: !hasFfmpeg }, async () => {
  const { annotateImage, stepsToVideo } = await import("../lib/video.mjs");
  const d = mkdtempSync(join(tmpdir(), "steps-"));
  const img = (name, color) => { const p = join(d, name); execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `color=c=${color}:s=320x240`, "-frames:v", "1", p]); return p; };
  const before = img("before.png", "white"), after = img("after.png", "gray");
  const boxed = join(d, "before-boxed.png");
  annotateImage({ input: before, output: boxed, box: { x: 50, y: 50, width: 80, height: 40 }, viewportWidth: 160 });
  const out = join(d, "steps.mp4");
  stepsToVideo({ frames: [{ image: boxed, duration: 1.5 }, { image: after, duration: 1 }], output: out });
  const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).toString());
  assert.ok(Math.abs(dur - 2.5) < 0.3, `duration ${dur}`);
  const [r, g, b] = pixel(out, 0.5, 101, 101);
  assert.ok(r > 180 && g < 90 && b < 90, `box scaled x2 should cover (101,101): ${r},${g},${b}`);
  const [r2, g2] = pixel(out, 2.0, 101, 101);
  assert.ok(Math.abs(r2 - g2) < 20, "result frame has no box");
});
