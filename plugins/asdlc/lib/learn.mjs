// Learning loop. Code collects failure signals from the record since
// the last pass; an agent distils lessons; lessons land in a capped, managed
// block in AGENTS.md so every future agent reads them.
import { existsSync, readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { recordRoot } from "./core.mjs";

const MAX_PER_SECTION = 12;
const BEGIN = "<!-- ASDLC:LESSONS:BEGIN -->";
const END = "<!-- ASDLC:LESSONS:END -->";

function walk(dir, pred, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, pred, out);
    else if (pred(e.name)) out.push(p);
  }
  return out;
}

const watermarkPath = (dir) => join(dir, ".asdlc/learn.json");
const since = (dir) => (existsSync(watermarkPath(dir)) ? JSON.parse(readFileSync(watermarkPath(dir), "utf8")).since : 0);

export function collectSignals(projectDir) {
  const dir = recordRoot(projectDir);
  const t0 = since(dir);
  const fresh = (p) => statSync(p).mtimeMs > t0;
  const rel = (p) => relative(dir, p);
  const out = [];
  const read = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
  for (const p of walk(join(dir, "docs/handoffs"), (n) => n.endsWith(".handoff.json")).filter(fresh)) {
    const h = read(p);
    if (!h) continue;
    if (h.decision?.decision === "reject") out.push({ kind: "handoff-rejected", ref: rel(p), detail: h.decision.reason });
    if (h.status === "failed" || h.status === "blocked") out.push({ kind: "handoff-failed", ref: rel(p), detail: [h.failure_class, h.residual_risk].filter(Boolean).join(": ") });
  }
  for (const p of walk(join(dir, ".asdlc/escalations"), (n) => n.endsWith(".json")).filter(fresh)) {
    const e = read(p);
    if (e) out.push({ kind: "escalation", ref: rel(p), detail: e.reason });
  }
  for (const p of walk(join(dir, "docs/uat"), (n) => n === "manifest.json").filter(fresh)) {
    for (const [ac, r] of Object.entries(read(p)?.records ?? {})) {
      if (r.verdict !== "VERIFIED") out.push({ kind: "uat-failed", ref: `${rel(p)}#${ac}`, detail: `${r.verdict}: expected ${r.claim}; observed ${r.observed}` });
    }
  }
  for (const p of walk(join(dir, "docs/uat"), (n) => n === "acceptance.json").filter(fresh)) {
    const a = read(p);
    if (a?.decision === "reject") out.push({ kind: "g2-reject", ref: rel(p), detail: a.note });
  }
  return out;
}

export function markLearned(projectDir) {
  const dir = recordRoot(projectDir);
  writeFileSync(watermarkPath(dir), JSON.stringify({ since: Date.now() }) + "\n");
}

function parseBlock(text) {
  const sections = new Map();
  let current = null;
  for (const line of text.split("\n")) {
    const h = /^### (.+)$/.exec(line);
    if (h) { current = h[1].trim(); sections.set(current, []); continue; }
    if (current && line.startsWith("- ")) sections.get(current).push(line.slice(2));
  }
  return sections;
}

export function lessonSections(projectDir) {
  const p = join(recordRoot(projectDir), "AGENTS.md");
  const text = existsSync(p) ? readFileSync(p, "utf8") : "";
  if (!text.includes(BEGIN) || !text.includes(END)) return new Map();
  return parseBlock(text.slice(text.indexOf(BEGIN) + BEGIN.length, text.indexOf(END)));
}

const lessonKey = (bullet) => bullet.replace(/\s*\(evidence: [^)]*\)\s*$/, "").trim().toLowerCase();

export function addLesson(projectDir, { section, lesson, evidence }) {
  const dir = recordRoot(projectDir);
  const p = join(dir, "AGENTS.md");
  const text = existsSync(p) ? readFileSync(p, "utf8") : "";
  const has = text.includes(BEGIN) && text.includes(END);
  const inner = has ? text.slice(text.indexOf(BEGIN) + BEGIN.length, text.indexOf(END)) : "";
  const sections = parseBlock(inner);
  const bullet = `${lesson.trim()}${evidence ? ` (evidence: ${evidence})` : ""}`;
  const list = (sections.get(section) ?? []).filter((b) => lessonKey(b) !== lessonKey(bullet));
  sections.set(section, [bullet, ...list].slice(0, MAX_PER_SECTION));
  const body = [...sections].map(([name, bullets]) => `### ${name}\n\n${bullets.map((b) => `- ${b}`).join("\n")}`).join("\n\n");
  const block = `${BEGIN}\n## Lessons learned (asdlc)\n\nWritten by the asdlc learning pass from rejected handoffs, failed UAT, escalations and G2 rejections. Newest first, ${MAX_PER_SECTION} per section.\n\n${body}\n${END}`;
  const next = has ? text.slice(0, text.indexOf(BEGIN)) + block + text.slice(text.indexOf(END) + END.length) : `${text.trimEnd()}\n\n${block}\n`.trimStart();
  writeFileSync(p, next);
  return { section, count: sections.get(section).length };
}
