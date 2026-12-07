// UAT demo video. Web: the live 1920x1080 recording of the real cursor and clicks,
// cut so every step keeps its real footage and every gap between steps (the agent
// thinking) becomes exactly PACE.gap seconds; a steady red box and a step label mark
// the element each step used. External (mobile/desktop): one framed still per step.
// ffmpeg builds often lack drawtext, so labels are PNGs rendered by agent-browser.
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export const VIDEO = { width: 1920, height: 1080, fps: 30 };
export const PACE = { lead: 0.3, tail: 1, check: 2, gap: 1.5, still: 3 };
const r3 = (n) => Math.round(n * 1000) / 1000;

export function probe(file) {
  const out = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file]).toString();
  const j = JSON.parse(out);
  return { width: j.streams[0].width, height: j.streams[0].height, duration: Number(j.format.duration) || 0 };
}

// steps: { kind: act|shot, s, e } in recording seconds (s: the cursor starts moving or
// the check is taken, e: the action returned). Returns the pieces of footage to keep,
// each { from, play, hold } (hold: freeze the last frame when footage ran out), and
// for each step the output window its box and label are shown in.
export function cut(steps, length) {
  const pieces = [], windows = [];
  let out = 0, used = 0;
  const take = (from, len, limit) => {
    const start = Math.min(Math.max(from, used), length);
    const play = Math.max(0, Math.min(len, limit - start, length - start));
    pieces.push({ from: r3(start), play: r3(play), hold: r3(len - play) });
    used = start + play;
    out += len;
    return start;
  };
  const begin = (i) => Math.max(0, steps[i].s - PACE.lead);
  take(Math.max(0, begin(0) - PACE.gap), PACE.gap, begin(0));
  steps.forEach((st, i) => {
    const limit = i + 1 < steps.length ? begin(i + 1) : length;
    const len = st.e - st.s + PACE.lead + (st.kind === "shot" ? PACE.check : PACE.tail);
    const at = out, start = take(begin(i), len, limit);
    windows.push({ from: r3(at + Math.max(0, st.s - start)), to: r3(at + len) });
    take(used, PACE.gap, limit);
  });
  return { pieces, windows, total: r3(out) };
}

// One small red chip per label ("2 · Click Add"), screenshotted from a page.
export function renderLabels(labels, dir, session) {
  const ab = (...a) => execFileSync("agent-browser", ["--session", session, ...a], { stdio: ["ignore", "pipe", "pipe"] });
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  try {
    ab("set", "viewport", "1920", "200");
    return labels.map((text, i) => {
      const html = join(dir, `label-${i}.html`), png = join(dir, `label-${i}.png`);
      writeFileSync(html, `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff"><span id="l" style="display:inline-block;max-width:1200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:#e11d1d;color:#fff;font:600 18px/1.2 -apple-system,system-ui,sans-serif;padding:4px 8px">${esc(text)}</span>`);
      ab("open", `file://${html}`);
      ab("screenshot", "#l", png);
      const { width, height } = probe(png);
      return { file: png, width, height };
    });
  } finally { try { ab("close"); } catch {} }
}

// Where a step's label goes: beside its box on the side whose pixels are emptiest
// (lowest spread in every frame given), so it never sits on the text it explains.
// Tried above, below, right, left; ties keep that order. frames: grayscale buffers.
export function placeLabel(box, label, frames, { W = VIDEO.width, H = VIDEO.height, gap = 6 } = {}) {
  if (!box) return { x: 24, y: 24 };
  const x0 = box.x - 4, y0 = box.y - 4, x1 = box.x + box.width + 4, y1 = box.y + box.height + 4;
  const fit = (x) => Math.round(Math.max(0, Math.min(W - label.width, x)));
  const spots = [
    { x: fit(x0), y: y0 - gap - label.height },
    { x: fit(x0), y: y1 + gap },
    { x: x1 + gap, y: (y0 + y1 - label.height) / 2 },
    { x: x0 - gap - label.width, y: (y0 + y1 - label.height) / 2 },
  ].map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }))
    .filter((p) => p.x >= 0 && p.y >= 0 && p.x + label.width <= W && p.y + label.height <= H);
  if (!spots.length) return { x: fit(x0), y: Math.max(0, Math.min(H - label.height, y1 + gap)) };
  const spread = (p) => Math.max(0, ...frames.map((f) => {
    let n = 0, sum = 0, sq = 0;
    for (let y = p.y; y < p.y + label.height; y += 2) for (let x = p.x; x < p.x + label.width; x += 2) {
      const v = f[y * W + x]; n++; sum += v; sq += v * v;
    }
    return n ? Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2)) : 0;
  }));
  return spots.reduce((best, p) => (spread(p) < spread(best) - 0.5 ? p : best));
}

export function grayFrame(file, t = 0) {
  return execFileSync("ffmpeg", ["-v", "error", "-ss", String(Math.max(0, t)), "-i", file, "-frames:v", "1", "-vf", `scale=${VIDEO.width}:${VIDEO.height}:force_original_aspect_ratio=decrease,pad=${VIDEO.width}:${VIDEO.height}:(ow-iw)/2:(oh-ih)/2`, "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 64 * 1024 * 1024 });
}

// notes: { box: {x,y,width,height} | null, label: {file,width,height} | null, frames: grayscale buffers, from, to } in output pixels and seconds.
function annotate(graph, input, notes, src) {
  const { width: W, height: H } = VIDEO;
  let cur = src;
  notes.forEach((n, k) => {
    const on = `enable='between(t,${n.from},${n.to})'`;
    if (n.box) {
      const x = Math.round(n.box.x - 4), y = Math.round(n.box.y - 4);
      graph.push(`[${cur}]drawbox=x=${x}:y=${y}:w=${Math.round(n.box.width + 8)}:h=${Math.round(n.box.height + 8)}:color=red:t=3:${on}[n${k}b]`);
      cur = `n${k}b`;
    }
    if (n.label) {
      const at = placeLabel(n.box, n.label, n.frames ?? [], { W, H });
      graph.push(`[${input(n.label.file)}:v]format=rgba[l${k}];[${cur}][l${k}]overlay=x=${at.x}:y=${at.y}:${on}[n${k}l]`);
      cur = `n${k}l`;
    }
  });
  return cur;
}

function run(args, graph, last, output) {
  const base = ["-v", "error", "-y", ...args, "-filter_complex", graph.join(";"), "-map", `[${last}]`, "-r", String(VIDEO.fps), "-pix_fmt", "yuv420p", "-an"];
  try { execFileSync("ffmpeg", [...base, "-c:v", "libx264", "-crf", "20", output], { stdio: ["ignore", "ignore", "pipe"] }); }
  catch { execFileSync("ffmpeg", [...base, output], { stdio: ["ignore", "ignore", "pipe"] }); }
  return output;
}

const frame = `scale=${VIDEO.width}:${VIDEO.height}:force_original_aspect_ratio=decrease,pad=${VIDEO.width}:${VIDEO.height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${VIDEO.fps},format=yuv420p`;

export function editLive({ raw, steps, output, labels }) {
  const { pieces, windows, total } = cut(steps, probe(raw).duration);
  const args = [], graph = [];
  let n = 0;
  const input = (file, opts = ["-loop", "1", "-t", String(total)]) => { args.push(...opts, "-i", file); return n++; };
  pieces.forEach((p, k) => {
    const play = Math.max(p.play, 0.05);
    const i = input(raw, ["-ss", String(p.from), "-t", String(play)]);
    graph.push(`[${i}:v]setpts=PTS-STARTPTS,${frame},tpad=stop_mode=clone:stop_duration=${r3(p.play + p.hold - play)},trim=duration=${r3(p.play + p.hold)}[p${k}]`);
  });
  graph.push(`${pieces.map((_, k) => `[p${k}]`).join("")}concat=n=${pieces.length}:v=1:a=0[cut]`);
  const { duration } = probe(raw);
  const framesOf = (st) => [st.s, Math.min(duration - 0.1, st.e + (st.kind === "shot" ? PACE.check : PACE.tail))].map((t) => grayFrame(raw, t));
  const last = annotate(graph, input, steps.map((st, i) => ({ box: st.box, label: labels?.[i] ?? null, frames: st.box && labels ? framesOf(st) : [], ...windows[i] })), "cut");
  run(args, graph, last, output);
  return { output, total, windows };
}

// External sessions: each screenshot letterboxed into the frame for PACE.still seconds.
export function editStills({ steps, output, labels }) {
  const args = [], graph = [];
  let n = 0;
  const input = (file, opts = ["-loop", "1", "-t", String(steps.length * PACE.still)]) => { args.push(...opts, "-i", file); return n++; };
  const notes = steps.map((st, i) => {
    const i0 = input(st.image, ["-loop", "1", "-t", String(PACE.still)]);
    graph.push(`[${i0}:v]${frame}[s${i}]`);
    const img = probe(st.image), f = Math.min(VIDEO.width / img.width, VIDEO.height / img.height);
    const ox = (VIDEO.width - img.width * f) / 2, oy = (VIDEO.height - img.height * f) / 2;
    const box = st.box && { x: ox + st.box.x * f, y: oy + st.box.y * f, width: st.box.width * f, height: st.box.height * f };
    return { box, label: labels?.[i] ?? null, frames: box && labels ? [grayFrame(st.image)] : [], from: i * PACE.still, to: (i + 1) * PACE.still };
  });
  graph.push(`${steps.map((_, i) => `[s${i}]`).join("")}concat=n=${steps.length}:v=1:a=0[cut]`);
  run(args, graph, annotate(graph, input, notes, "cut"), output);
  return { output, total: steps.length * PACE.still };
}

export function labelsFor(steps, dir, session) {
  const art = join(dir, "labels");
  mkdirSync(art, { recursive: true });
  try { return { labels: renderLabels(steps.map((st, i) => `${i + 1} · ${st.label}`), art, session), note: null }; }
  catch (e) { return { labels: null, note: `labels unavailable (${String(e.stderr || e.message).split("\n")[0].slice(0, 120)}): red boxes only` }; }
}
