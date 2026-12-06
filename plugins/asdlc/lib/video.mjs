// UAT demo video: burn a red box onto each element the UAT verifier acted on.
// Labels are drawn with drawtext when this ffmpeg has it; they always go to an
// .srt caption file next to the video.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const num = (n) => String(Math.round(n * 100) / 100);

export function probeSize(file) {
  const out = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", file]).toString();
  const s = JSON.parse(out).streams[0];
  return { width: s.width, height: s.height };
}

let filters;
export function hasFilter(name) {
  filters ??= execFileSync("ffmpeg", ["-hide_banner", "-filters"], { stdio: ["ignore", "pipe", "ignore"] }).toString();
  return new RegExp(`\\s${name}\\s`).test(filters);
}

const escText = (s) => String(s).replace(/[\\':,%]/g, (c) => `\\${c}`);

export function boxFilter(actions, { scale = 1, before = 0.3, after = 1.5, thickness = 4, labels = false } = {}) {
  const parts = [];
  for (const a of actions) {
    if (!a.box) continue;
    const x = Math.round(a.box.x * scale), y = Math.round(a.box.y * scale);
    const w = Math.round(a.box.width * scale), h = Math.round(a.box.height * scale);
    const on = `enable='between(t,${num(Math.max(0, a.t - before))},${num(a.t + after)})'`;
    parts.push(`drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=red:t=${thickness}:${on}`);
    if (labels && a.label) {
      parts.push(`drawtext=text='${escText(a.label)}':x=${x}:y=${Math.max(0, y - 28)}:fontsize=20:fontcolor=white:box=1:boxcolor=red:boxborderw=4:${on}`);
    }
  }
  return parts.length ? parts.join(",") : "null";
}

const srtTime = (t) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

export function writeCaptions(path, actions, { before = 0.3, after = 1.5 } = {}) {
  const rows = actions.filter((a) => a.label).map((a, i) => `${i + 1}\n${srtTime(a.t - before)} --> ${srtTime(a.t + after)}\n${a.label}\n`);
  writeFileSync(path, rows.join("\n"));
  return path;
}

export function annotateVideo({ input, output, actions, viewportWidth, scale }) {
  const size = probeSize(input);
  const s = scale ?? (viewportWidth ? size.width / viewportWidth : 1);
  const vf = boxFilter(actions, { scale: s, labels: hasFilter("drawtext") });
  const base = ["-v", "error", "-y", "-i", input, "-vf", vf, "-pix_fmt", "yuv420p", "-an"];
  try {
    execFileSync("ffmpeg", [...base, "-c:v", "libx264", output], { stdio: ["ignore", "ignore", "pipe"] });
  } catch {
    execFileSync("ffmpeg", [...base, output], { stdio: ["ignore", "ignore", "pipe"] });
  }
  const captions = writeCaptions(output.replace(/\.[^.]+$/, ".srt"), actions);
  return { output, captions, scale: s, labelsBurned: hasFilter("drawtext") };
}

// Step video: a still per step (the "before" shot with a red box around the
// element about to be used, then the "after" shot), each held for a fixed time.
// Timing does not depend on how the browser's screencast drops idle frames.
export function annotateImage({ input, output, box, viewportWidth, scale }) {
  const s = scale ?? (viewportWidth ? probeSize(input).width / viewportWidth : 1);
  const vf = box ? boxFilter([{ t: 0, box }], { scale: s, before: 0, after: 1e6 }).replace(/:enable='[^']*'/g, "") : "null";
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", input, "-vf", vf, "-frames:v", "1", "-update", "1", output], { stdio: ["ignore", "ignore", "pipe"] });
  return output;
}

export function stepsToVideo({ frames, output, fps = 10 }) {
  const { width, height } = probeSize(frames[0].image);
  const w = width - (width % 2), h = height - (height % 2);
  const inputs = frames.flatMap((f) => ["-loop", "1", "-framerate", String(fps), "-t", String(f.duration), "-i", f.image]);
  const scaled = frames.map((_, i) => `[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p[v${i}]`);
  const graph = `${scaled.join(";")};${frames.map((_, i) => `[v${i}]`).join("")}concat=n=${frames.length}:v=1:a=0[out]`;
  const base = ["-v", "error", "-y", ...inputs, "-filter_complex", graph, "-map", "[out]", "-r", String(fps), "-an"];
  try { execFileSync("ffmpeg", [...base, "-c:v", "libx264", output], { stdio: ["ignore", "ignore", "pipe"] }); }
  catch { execFileSync("ffmpeg", [...base, output], { stdio: ["ignore", "ignore", "pipe"] }); }
  return output;
}
