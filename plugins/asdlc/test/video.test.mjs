// UAT demo video: the human follows it like a how-to guide, so its pacing must come
// from what each step says, never from how long the agent took between screenshots,
// and every change on screen must be a glide or a crossfade, never a jump.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { plan, readTime, PACE, makeTutorial, probeSize, writeCaptions } from "../lib/video.mjs";

const hasFfmpeg = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } })();

const act = (label, extra = {}) => ({ kind: "act", label, before: "b.png", after: "a.png", target: { x: 100, y: 80 }, ...extra });

test("pacing comes from the caption: longer text holds longer, within a floor and a ceiling", () => {
  assert.equal(readTime("Click Add"), 2.2);
  assert.ok(readTime("Type your full name, then the email you signed up with") > 3);
  assert.equal(readTime("word ".repeat(60)), 6);
});

test("same steps give the same timeline whatever happened while recording", () => {
  const steps = [act("Click Add", { capturedAt: 1 }), { kind: "shot", label: "You now see Buy milk", after: "c.png" }];
  const slow = [act("Click Add", { capturedAt: 90 }), { kind: "shot", label: "You now see Buy milk", after: "c.png" }];
  assert.deepEqual(plan(steps).timeline, plan(slow).timeline);
});

test("an action glides the cursor to its target, clicks, and only then fades to the result", () => {
  const { clips } = plan([act("Click Add")], { start: { x: 0, y: 0 } });
  const [title, move, result, end] = clips;
  assert.equal(title.card, "title");
  assert.equal(end.card, "end");
  assert.deepEqual(move.cursor.to, { x: 100, y: 80 });
  assert.ok(move.cursor.t0 >= PACE.fade, "glide starts once the previous clip has faded out");
  assert.ok(move.click + PACE.click <= move.duration - PACE.fade, "the click finishes before the crossfade begins");
  assert.equal(result.image, "a.png");
  assert.deepEqual(result.cursor.from, result.cursor.to, "the cursor rests on the result");
  assert.ok(result.duration - PACE.fade >= readTime("Click Add"), "the result stays long enough to read");
  assert.equal(result.at, Math.round((move.at + move.duration - PACE.fade) * 100) / 100, "clips overlap by one crossfade");
});

test("captions cover the steps back to back, after the title card, with the AC id kept in the srt", () => {
  const { timeline } = plan([act("Click Add", { ac: "AC-todo-1" }), { kind: "shot", label: "You now see Buy milk", ac: "AC-todo-1", after: "c.png" }]);
  assert.ok(timeline[0].start >= PACE.title - PACE.fade);
  assert.equal(Math.round((timeline[0].start + timeline[0].duration) * 100) / 100, timeline[1].start);
  const d = mkdtempSync(join(tmpdir(), "srt-"));
  const srt = readFileSync(writeCaptions(join(d, "demo.srt"), timeline), "utf8");
  assert.match(srt, /^1\n00:00:0\d,\d{3} --> /);
  assert.match(srt, /\[AC-todo-1\] Click Add/);
});

function pixel(file, t, x, y) {
  const buf = execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  const { width } = probeSize(file);
  const i = (y * width + x) * 3;
  return [buf[i], buf[i + 1], buf[i + 2]];
}

test("tutorial video: cursor moves to the element, then the screen crossfades to the result", { skip: !hasFfmpeg }, () => {
  const d = mkdtempSync(join(tmpdir(), "tut-"));
  const img = (name, color) => { const p = join(d, name); execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `color=c=${color}:s=320x240`, "-frames:v", "1", p]); return p; };
  const before = img("before.png", "white"), after = img("after.png", "black");
  const r = makeTutorial({ steps: [{ kind: "act", label: "Click Save", before, after, box: { x: 50, y: 50, width: 80, height: 40 } }], dir: d, title: "Save", viewportWidth: 160 });
  for (const f of [r.demo, r.captions, r.transcript]) assert.ok(existsSync(f), f);
  const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", r.demo]).toString());
  assert.ok(Math.abs(dur - r.total) < 0.1, `duration ${dur} vs planned ${r.total}`);
  const move = r.clips.find((c) => c.cursor && c.click !== undefined), result = r.clips[r.clips.indexOf(move) + 1];
  const dark = (p) => p.every((v) => v < 90); // the arrow's outline, just left of its tip
  const { from, to } = move.cursor;
  assert.ok(dark(pixel(r.demo, move.at + PACE.fade - 0.1, Math.round(from.x) - 2, Math.round(from.y) + 10)), "cursor waits at its start");
  assert.ok(dark(pixel(r.demo, move.click + move.at + 0.05, 178, 150)), "cursor reached the box centre (x2 CSS scale)");
  assert.ok(!dark(pixel(r.demo, move.click + move.at + 0.05, Math.round(from.x) - 2, Math.round(from.y) + 10)), "and left its start");
  const [mid] = pixel(r.demo, result.at + PACE.fade / 2, 10, 10);
  assert.ok(mid > 60 && mid < 200, `half way through the crossfade the screen is a blend, got ${mid}`);
  assert.match(readFileSync(r.transcript, "utf8"), /1\. Click Save\n.*Frame: \[after\.png\]/);
});
