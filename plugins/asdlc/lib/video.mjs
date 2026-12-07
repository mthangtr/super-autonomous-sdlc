// UAT demo video, edited as a how-to guide: a title card, then per step a caption
// band, a cursor that glides to the element and clicks, a crossfade to the result,
// and an end card. Every duration comes from the step's content (caption length),
// never from when the screenshots were taken, so the agent's thinking time and the
// script's run time never show in the video.
// ffmpeg builds often lack drawtext/subtitles, so text is rendered to PNGs by
// agent-browser; the cursor and click ripple are PNGs drawn here.
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
import { deflateSync } from "node:zlib";

export const PACE = { fps: 25, fade: 0.5, glide: 0.9, click: 0.5, key: 0.8, title: 4, end: 3, band: 120 };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r2 = (n) => Math.round(n * 100) / 100;

// About 170 words a minute plus a beat to find the caption.
export const readTime = (text) => r2(clamp(1.2 + String(text).trim().split(/\s+/).length / 2.8, 2.2, 6));

export function probeSize(file) {
  const out = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", file]).toString();
  const s = JSON.parse(out).streams[0];
  return { width: s.width, height: s.height };
}

// Steps → clips on one timeline. Clip k starts at `at` and overlaps the next by PACE.fade.
// A step: { label, ac, kind: open|act|shot|add, action, text, before, after, target: {x,y} | null }.
export function plan(steps, { cards = true, start = null } = {}) {
  const { fade, glide, click, key } = PACE;
  const clips = [];
  let pos = start ?? { x: 0, y: 0 };
  if (cards) clips.push({ card: "title", duration: PACE.title });
  steps.forEach((st, i) => {
    const read = readTime(st.label);
    const still = (image, duration) => clips.push({ step: i, image, duration: r2(duration), cursor: { from: pos, to: pos } });
    if (st.target) {
      const move = { step: i, image: st.before ?? st.after, cursor: { from: pos, to: st.target, t0: fade, t1: fade + glide }, click: fade + glide, box: st.box };
      pos = st.target;
      if (st.before && st.before !== st.after) {
        clips.push({ ...move, duration: r2(fade + glide + click + fade) });
        still(st.after, read + fade);
      } else clips.push({ ...move, duration: r2(fade + glide + click + read + fade) });
    } else if (st.before) {
      still(st.before, fade + key);
      still(st.after, read + fade);
    } else still(st.after, read + fade);
  });
  if (cards) clips.push({ card: "end", duration: PACE.end });
  let at = 0;
  for (const c of clips) { c.at = r2(at); at += c.duration - fade; }
  const total = r2(at + fade);
  const begins = steps.map((_, i) => { const c = clips.find((x) => x.step === i); return c.at === 0 ? 0 : r2(c.at + fade / 2); });
  const endAt = cards ? r2(clips.at(-1).at + fade / 2) : total;
  const timeline = steps.map((st, i) => ({ step: i + 1, start: begins[i], duration: r2((begins[i + 1] ?? endAt) - begins[i]), label: st.label, ac: st.ac ?? null }));
  return { clips, timeline, total };
}

const srtTime = (t) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
const clock = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${(t % 60).toFixed(1).padStart(4, "0")}`;

export function writeCaptions(path, timeline) {
  const rows = timeline.map((s, i) => `${i + 1}\n${srtTime(s.start)} --> ${srtTime(s.start + s.duration)}\n${s.ac ? `[${s.ac}] ` : ""}${s.label}\n`);
  writeFileSync(path, rows.join("\n"));
  return path;
}

export function writeTranscript(path, { title, timeline, frames }) {
  const rows = timeline.map((s, i) => `${s.step}. ${s.label}${s.ac ? ` (${s.ac})` : ""}\n   ${clock(s.start)}, ${s.duration}s. Frame: [${basename(frames[i])}](${basename(frames[i])})`);
  writeFileSync(path, `# ${title}\n\nVideo: demo.mp4. Captions: demo.srt.\n\n${rows.join("\n")}\n`);
  return path;
}

// PNG writer and a 4x4-supersampled rasterizer for the cursor and ripple.
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(path, w, h, px) {
  const chunk = (type, data) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0); b.write(type, 4, "ascii"); data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
  return path;
}
function raster(w, h, paint) {
  const px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
      const c = paint(x + (sx + 0.5) / 4, y + (sy + 0.5) / 4);
      if (c) { r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]; }
    }
    const i = (y * w + x) * 4;
    if (a) { px[i] = r / a; px[i + 1] = g / a; px[i + 2] = b / a; px[i + 3] = (a / 16) * 255; }
  }
  return px;
}
const segDist = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const inside = (x, y, pts) => {
  let on = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on;
  }
  return on;
};

// Arrow cursor: white with a dark outline; its tip (the hotspot) sits at CURSOR.hot.
export const CURSOR = { w: 30, h: 42, hot: 3 };
export const RIPPLE = { size: 80, frames: 12 };
export function drawPointer(dir) {
  const k = 1.6, o = CURSOR.hot;
  const pts = [[0, 0], [0, 17], [4, 13], [7, 20], [10, 19], [7, 12], [12, 12]].map(([x, y]) => [o + x * k, o + y * k]);
  const cursor = png(join(dir, "cursor.png"), CURSOR.w, CURSOR.h, raster(CURSOR.w, CURSOR.h, (x, y) => {
    if (inside(x, y, pts)) return [255, 255, 255, 1];
    for (let i = 0; i < pts.length; i++) if (segDist(x, y, pts[i], pts[(i + 1) % pts.length]) < 1.6) return [17, 24, 39, 1];
    return null;
  }));
  const { size, frames } = RIPPLE, c = size / 2;
  for (let f = 0; f < frames; f++) {
    const p = f / (frames - 1), rad = 8 + (c - 10) * p, fade = 1 - p;
    png(join(dir, `ripple-${String(f).padStart(2, "0")}.png`), size, size, raster(size, size, (x, y) => {
      const d = Math.hypot(x - c, y - c);
      if (Math.abs(d - rad) < 2.5) return [245, 158, 11, 0.95 * fade];
      if (d < rad) return [245, 158, 11, 0.3 * fade];
      return null;
    }));
  }
  return { cursor, ripple: join(dir, "ripple-%02d.png") };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const page = (body, css) => `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}html,body{width:100vw;height:100vh;overflow:hidden;background:#111827;color:#f9fafb;font-family:-apple-system,system-ui,"Segoe UI",sans-serif}${css}</style><body>${body}`;

export function bandHtml(st, n, of, w) {
  const fs = clamp(Math.round(w / 26), 16, 30);
  const tag = st.kind === "open" ? "Start" : st.kind === "shot" ? "✓ Check" : `Step ${n} of ${of}`;
  const typed = ["fill", "type"].includes(st.action) && st.text && !st.label.toLowerCase().includes(st.text.toLowerCase());
  const chip = st.action === "press" ? st.text : typed ? `“${st.text}”` : "";
  return page(`<div class="b"><div class="m"><span>${esc(tag)}</span><span>${esc(st.ac)}</span></div><div class="t">${esc(st.label)}${chip ? ` <kbd>${esc(chip)}</kbd>` : ""}</div></div>`,
    `.b{height:100vh;padding:${Math.round(fs * 0.55)}px ${Math.round(fs)}px;display:flex;flex-direction:column;justify-content:center;gap:${Math.round(fs * 0.3)}px;border-top:3px solid #f59e0b}
.m{display:flex;justify-content:space-between;font-size:${Math.max(11, Math.round(fs * 0.55))}px;letter-spacing:.06em;text-transform:uppercase;color:#fbbf24;font-weight:600}
.t{font-size:${fs}px;font-weight:600;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
kbd{font:600 ${Math.round(fs * 0.85)}px ui-monospace,Menlo,monospace;background:#374151;border:1px solid #6b7280;border-bottom-width:3px;border-radius:6px;padding:0 .35em;margin-left:.2em}`);
}

export function cardHtml(kind, { title, steps, w }) {
  const fs = clamp(Math.round(w / 14), 26, 56);
  const acs = [...new Set(steps.map((s) => s.ac).filter(Boolean))];
  const actions = steps.filter((s) => s.kind === "act" || s.kind === "add");
  const list = actions.slice(0, 6).map((s) => `<li>${esc(s.label)}</li>`).join("") + (actions.length > 6 ? "<li>…</li>" : "");
  const body = kind === "title"
    ? `<p class="k">How to use</p><h1>${esc(title)}</h1><p class="s">Walkthrough of the running product in ${actions.length} steps.</p><ol>${list}</ol>`
    : `<p class="k">Done</p><h1>That is the whole flow.</h1><p class="s">${acs.length ? `Covers ${esc(acs.join(", "))}.` : ""} Step list with frames: demo.md. Captions: demo.srt.</p>`;
  return page(`<div class="c">${body}</div>`,
    `.c{height:100vh;padding:0 ${Math.round(fs)}px;display:flex;flex-direction:column;justify-content:center;gap:${Math.round(fs * 0.35)}px}
.k{font-size:${Math.max(12, Math.round(fs * 0.4))}px;letter-spacing:.12em;text-transform:uppercase;color:#fbbf24;font-weight:700}
h1{font-size:${fs}px;line-height:1.1}.s{font-size:${Math.max(15, Math.round(fs * 0.45))}px;color:#d1d5db}
ol{font-size:${Math.max(14, Math.round(fs * 0.38))}px;color:#e5e7eb;padding-left:1.3em;line-height:1.5;margin-top:${Math.round(fs * 0.2)}px}`);
}

// Render HTML snippets to PNGs in one headless agent-browser session.
export function renderPages(items, session) {
  const ab = (...a) => execFileSync("agent-browser", ["--session", session, ...a], { stdio: ["ignore", "pipe", "pipe"] });
  let size = "";
  try {
    for (const it of items) {
      writeFileSync(it.file.replace(/\.png$/, ".html"), it.html);
      if (size !== `${it.w}x${it.h}`) { ab("set", "viewport", String(it.w), String(it.h)); size = `${it.w}x${it.h}`; }
      ab("open", `file://${it.file.replace(/\.png$/, ".html")}`);
      ab("screenshot", it.file);
    }
  } finally { try { ab("close"); } catch {} }
}

const ease = (c) => { const p = `clip((t-${c.t0})/${r2(c.t1 - c.t0)},0,1)`; return `(${p}*${p}*(3-2*${p}))`; };
const along = (c, axis) => c.t0 === undefined || c.from[axis] === c.to[axis] ? String(Math.round(c.to[axis])) : `${Math.round(c.from[axis])}+${Math.round(c.to[axis] - c.from[axis])}*${ease(c)}`;

function encode(clips, { W, H, band, output, pointer }) {
  const { fps, fade } = PACE;
  const args = [], graph = [];
  let n = 0;
  const input = (file, duration, loop = true) => { args.push(...(loop ? ["-loop", "1", "-t", String(duration)] : []), "-framerate", String(fps), "-i", file); return n++; };
  clips.forEach((c, k) => {
    if (c.card) {
      graph.push(`[${input(c.cardImage, c.duration)}:v]scale=${W}:${H + band},setsar=1,fps=${fps},format=yuv420p[v${k}]`);
      return;
    }
    let chain = `[${input(c.image, c.duration)}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=white,setsar=1`;
    if (c.box) chain += `,drawbox=x=${Math.round(c.box.x - 4)}:y=${Math.round(c.box.y - 4)}:w=${Math.round(c.box.width + 8)}:h=${Math.round(c.box.height + 8)}:color=0xF59E0B@0.9:t=3`;
    graph.push(`${chain}[s${k}]`);
    let cur = `s${k}`;
    if (c.band) { graph.push(`[${input(c.band, c.duration)}:v]scale=${W}:${band},setsar=1[b${k}];[s${k}][b${k}]vstack[sb${k}]`); cur = `sb${k}`; }
    if (c.click !== undefined) {
      const rc = RIPPLE.size / 2;
      graph.push(`[${input(pointer.ripple, 0, false)}:v]setpts=PTS-STARTPTS+${c.click}/TB[r${k}];[${cur}][r${k}]overlay=x=${Math.round(c.cursor.to.x - rc)}:y=${Math.round(c.cursor.to.y - rc)}:eof_action=pass[rp${k}]`);
      cur = `rp${k}`;
    }
    graph.push(`[${input(pointer.cursor, c.duration)}:v]null[c${k}];[${cur}][c${k}]overlay=x='${along(c.cursor, "x")}-${CURSOR.hot}':y='${along(c.cursor, "y")}-${CURSOR.hot}':shortest=1,fps=${fps},format=yuv420p[v${k}]`);
  });
  let last = "v0";
  for (let k = 1; k < clips.length; k++) {
    graph.push(`[${last}][v${k}]xfade=transition=fade:duration=${fade}:offset=${clips[k].at}[x${k}]`);
    last = `x${k}`;
  }
  const base = ["-v", "error", "-y", ...args, "-filter_complex", graph.join(";"), "-map", `[${last}]`, "-r", String(fps), "-pix_fmt", "yuv420p", "-an"];
  try { execFileSync("ffmpeg", [...base, "-c:v", "libx264", "-crf", "20", output], { stdio: ["ignore", "ignore", "pipe"] }); }
  catch { execFileSync("ffmpeg", [...base, output], { stdio: ["ignore", "ignore", "pipe"] }); }
  return output;
}

// steps: as recorded by the CLI, boxes in CSS px (web, scaled by image/viewport) or image px (external).
export function makeTutorial({ steps, dir, title, viewportWidth, session = "asdlc-text" }) {
  const sizes = new Map();
  const size = (f) => { if (!sizes.has(f)) sizes.set(f, probeSize(f)); return sizes.get(f); };
  const first = size(steps[0].after);
  const k = Math.min(1, 1280 / first.width, 1000 / first.height);
  const even = (v) => Math.round(v * k / 2) * 2;
  const W = even(first.width), H = even(first.height);
  const placed = steps.map((st) => {
    if (!st.box) return { ...st, target: null };
    const img = size(st.before ?? st.after);
    const css = st.scale ?? (viewportWidth ? img.width / viewportWidth : 1);
    const f = Math.min(W / img.width, H / img.height) * css;
    const ox = (W - img.width * f / css) / 2, oy = (H - img.height * f / css) / 2;
    const box = { x: ox + st.box.x * f, y: oy + st.box.y * f, width: st.box.width * f, height: st.box.height * f };
    return { ...st, box, target: { x: box.x + box.width / 2, y: box.y + box.height / 2 } };
  });
  const art = join(dir, "edit");
  mkdirSync(art, { recursive: true });
  const doing = (s) => s.kind === "act" || s.kind === "add";
  const actions = placed.filter(doing).length;
  let a = 0;
  const pages = placed.map((st, i) => ({ file: join(art, `band-${String(i).padStart(2, "0")}.png`), html: bandHtml(st, doing(st) ? ++a : a, actions, W), w: W, h: PACE.band }));
  pages.push({ file: join(art, "title.png"), html: cardHtml("title", { title, steps: placed, w: W }), w: W, h: H + PACE.band });
  pages.push({ file: join(art, "end.png"), html: cardHtml("end", { title, steps: placed, w: W }), w: W, h: H + PACE.band });
  let text = "burned in";
  try { renderPages(pages, session); } catch (e) { text = `unavailable (${String(e.stderr || e.message).split("\n")[0].slice(0, 120)}): captions only in demo.srt and demo.md`; }
  const cards = text === "burned in";
  const { clips, timeline, total } = plan(placed, { cards, start: { x: W * 0.5, y: H * 0.65 } });
  for (const c of clips) {
    if (c.card) c.cardImage = join(art, `${c.card}.png`);
    else if (cards) c.band = pages[c.step].file;
  }
  const demo = encode(clips, { W, H, band: cards ? PACE.band : 0, output: join(dir, "demo.mp4"), pointer: drawPointer(art) });
  const captions = writeCaptions(join(dir, "demo.srt"), timeline);
  const transcript = writeTranscript(join(dir, "demo.md"), { title, timeline, frames: placed.map((s) => s.after) });
  return { demo, captions, transcript, text, total, timeline, clips };
}
