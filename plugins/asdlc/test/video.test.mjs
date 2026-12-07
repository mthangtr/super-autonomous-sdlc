// UAT demo video: the human watches the real recording, so each step keeps its real
// footage, but the time the agent spent thinking between steps must not show: every
// gap is cut to the same length, and a steady red box marks what each step used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { cut, PACE, VIDEO, editLive, editStills, probe } from "../lib/video.mjs";

const hasFfmpeg = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } })();

// Three clicks (0.6s each: cursor move + click) separated by the given think times.
function session(waits) {
  const steps = [];
  let t = 2;
  for (const w of [...waits, 0]) {
    steps.push({ kind: "act", s: t, e: t + 0.6 });
    t += 0.6 + PACE.lead + PACE.tail + w;
  }
  return { steps, length: t + 2 };
}

test("think time between steps does not change the demo: 3s and 20s waits cut to the same length", () => {
  const fast = cut(session([3, 3]).steps, session([3, 3]).length);
  const slow = cut(session([20, 20]).steps, session([20, 20]).length);
  assert.ok(Math.abs(fast.total - slow.total) < 0.2, `${fast.total} vs ${slow.total}`);
  assert.deepEqual(fast.windows, slow.windows);
});

test("every gap between steps is exactly PACE.gap, and each step keeps its real footage", () => {
  const { steps, length } = session([3, 20]);
  const { pieces, windows } = cut(steps, length);
  for (let i = 1; i < windows.length; i++) {
    assert.equal(Math.round((windows[i].from - PACE.lead - windows[i - 1].to) * 1000) / 1000, PACE.gap);
  }
  const step2 = pieces[3];
  assert.equal(step2.from, Math.round((steps[1].s - PACE.lead) * 1000) / 1000, "the step starts just before the cursor moves");
  assert.equal(step2.hold, 0, "real footage, not a frozen frame");
  assert.equal(Math.round((windows[1].to - windows[1].from) * 1000) / 1000, 0.6 + PACE.tail, "box from the move until a second after the action");
});

test("steps glued together still get the full gap, by holding the last real frame", () => {
  const steps = [{ kind: "act", s: 2, e: 2.6 }, { kind: "act", s: 2.8, e: 3.4 }];
  const { pieces } = cut(steps, 6);
  assert.ok(pieces[1].hold > 0, "the first step ran into the second, so its tail is held");
  assert.equal(pieces.reduce((a, p) => a + p.play + p.hold, 0).toFixed(3), cut(steps, 6).total.toFixed(3));
});

function pixel(file, t, x, y) {
  const buf = execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", file, "-frames:v", "1", "-vf", `crop=2:2:${x}:${y}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  return [buf[0], buf[1], buf[2]];
}
const red = ([r, g, b]) => r > 180 && g < 80 && b < 80;

test("live edit: 1920x1080, planned length, red box only while its step plays", { skip: !hasFfmpeg }, () => {
  const d = mkdtempSync(join(tmpdir(), "live-"));
  const raw = join(d, "raw.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `color=c=white:s=${VIDEO.width}x${VIDEO.height}:d=30:r=30`, "-pix_fmt", "yuv420p", raw]);
  const box = { x: 800, y: 500, width: 200, height: 60 };
  const steps = [{ kind: "act", s: 3, e: 3.6, box }, { kind: "shot", s: 20, e: 20 }];
  const r = editLive({ raw, steps, output: join(d, "demo.mp4"), labels: null });
  const v = probe(r.output);
  assert.deepEqual([v.width, v.height], [VIDEO.width, VIDEO.height]);
  assert.ok(Math.abs(v.duration - r.total) < 0.1, `duration ${v.duration} vs ${r.total}`);
  const w = r.windows[0];
  assert.ok(red(pixel(r.output, (w.from + w.to) / 2, 797, 530)), "box on during the step");
  assert.ok(!red(pixel(r.output, w.to + PACE.gap / 2, 797, 530)), "box off in the gap");
});

test("external stills are framed at 1920x1080 with the box scaled into the frame", { skip: !hasFfmpeg }, () => {
  const d = mkdtempSync(join(tmpdir(), "stills-"));
  const image = join(d, "s.png");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=white:s=540x1080", "-frames:v", "1", image]);
  const r = editStills({ steps: [{ image, box: { x: 100, y: 100, width: 200, height: 50 } }, { image, box: null }], output: join(d, "demo.mp4"), labels: null });
  const v = probe(r.output);
  assert.deepEqual([v.width, v.height], [VIDEO.width, VIDEO.height]);
  assert.ok(red(pixel(r.output, 1, 690 + 97, 120)), "box at x=100 inside the letterboxed image (offset 690)");
  assert.ok(!red(pixel(r.output, 4, 690 + 97, 120)), "no box on the step without one");
});

test("a step's label goes beside its box where the frame is empty, never on the text above it", async () => {
  const { placeLabel } = await import("../lib/video.mjs");
  const W = 400, H = 300, blank = () => Buffer.alloc(W * H, 255);
  const box = { x: 100, y: 120, width: 120, height: 30 }, label = { width: 140, height: 24 };
  assert.deepEqual(placeLabel(box, label, [blank()], { W, H }), { x: 96, y: 86 }, "empty page: above, the usual spot");
  const busy = blank();
  for (let y = 80; y < 112; y++) for (let x = 0; x < W; x++) busy[y * W + x] = Math.floor(x / 3) % 2 ? 0 : 255;
  const below = blank();
  for (let y = 150; y < 190; y++) for (let x = 0; x < W; x++) below[y * W + x] = Math.floor(x / 3) % 2 ? 0 : 255;
  const spot = placeLabel(box, label, [busy, below], { W, H });
  assert.ok(spot.x >= box.x + box.width, `text above in one frame and below in another: goes right, got ${JSON.stringify(spot)}`);
});
