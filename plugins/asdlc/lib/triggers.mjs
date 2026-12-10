// Code triggers: the rows of the trigger table (protocol skill, Triggers) whose
// condition the record can answer. Each returns { skill, role, reason } while its
// condition holds and nothing otherwise; judgment triggers live in the role skills.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, matchesGlob } from "node:path";
import { execFileSync } from "node:child_process";
import { recordRoot, readState, NOT_CODE } from "./core.mjs";
import { lessonSections } from "./learn.mjs";

export const CODE_TRIGGERS = ["onboard-repository", "recall", "ketchup", "ketchup-video", "no-prose", "maintain-formal-verification-skill"];

const NOT_PROJECT = [/^docs\//, /^\.asdlc\//, /^\.claude\//, /^AGENTS\.md$/, /^CLAUDE\.md$/, /^\.gitignore$/];
export const isRecordPath = (f) => NOT_PROJECT.some((re) => re.test(f));
const NO_PROSE_AT = 10;
const VIDEO_COMMITS = 20;

const git = (dir, ...a) => { try { return execFileSync("git", a, { cwd: dir, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return ""; } };
const lines = (s) => s.split("\n").filter(Boolean);
const productCommits = (dir, ...range) => lines(git(dir, "log", "--format=%H", ...range, "--", ".", ...NOT_CODE));

function epicBriefs(dir) {
  const base = join(dir, "docs/handoffs");
  if (!existsSync(base)) return [];
  return readdirSync(base).flatMap((epic) => {
    const d = join(base, epic);
    try { return readdirSync(d).filter((f) => f.endsWith(".brief.json")).map((f) => ({ epic, file: f, brief: JSON.parse(readFileSync(join(d, f), "utf8")) })); }
    catch { return []; }
  });
}

function formalCovers(dir) {
  const base = join(dir, ".claude/skills");
  if (!existsSync(base)) return [];
  return readdirSync(base).filter((n) => n.startsWith("verify-formal-")).flatMap((n) => {
    const p = join(base, n, "SKILL.md");
    if (!existsSync(p)) return [];
    const m = /^covers:\s*(\[.*\])\s*$/m.exec(readFileSync(p, "utf8").split(/^---\s*$/m)[1] ?? "");
    try { const c = m ? JSON.parse(m[1]) : []; const globs = Array.isArray(c) ? c.filter((g) => typeof g === "string") : []; return globs.length ? [{ skill: n, covers: globs }] : []; } catch { return []; }
  });
}

export function computeTriggers(projectDir, { role } = {}) {
  const dir = recordRoot(projectDir);
  const state = readState(dir);
  const features = Object.entries(state.features ?? {});
  const out = [];
  const add = (skill, r, reason) => { if (!role || role === r) out.push({ skill, role: r, reason }); };

  const own = lines(git(dir, "ls-files")).filter((f) => !isRecordPath(f));
  if (own.length && !state.onboarded) add("onboard-repository", "supervisor", `the repo has ${own.length} tracked file(s) outside docs/ and has not been onboarded; onboard before the first grill, then run asdlc onboard mark`);

  const inFlight = features.filter(([, s]) => !["grill", "delivered"].includes(s.phase));
  if (inFlight.length) add("recall", "supervisor", `work in flight: ${inFlight.map(([f, s]) => `${f} (${s.phase})`).join(", ")}; rebuild the current state before acting`);

  const since = features.filter(([, s]) => s.phase !== "delivered" && (s.human_sha ? productCommits(dir, `${s.human_sha}..HEAD`).length : false));
  if (since.length) add("ketchup", "supervisor", `product commits since the human last answered on ${since.map(([f]) => f).join(", ")}`);

  const briefs = epicBriefs(dir);
  for (const [f, s] of features.filter(([, s]) => s.phase === "uat-passed")) {
    const epics = briefs.filter((b) => b.file === "epic.brief.json" && b.brief.feature === f).length;
    const commits = s.g1_sha ? productCommits(dir, `${s.g1_sha}..HEAD`).length : 0;
    if (epics >= 2 || commits > VIDEO_COMMITS) add("ketchup-video", "supervisor", `${f} spans ${epics} epic(s) and ${commits} product commit(s) since G1; catch the human up before the demo`);
  }

  for (const [section, bullets] of lessonSections(dir)) {
    if (bullets.length >= NO_PROSE_AT) add("no-prose", "supervisor", `AGENTS.md lessons section "${section}" has ${bullets.length} lines (cap 12); turn rules into checks or prune`);
  }

  const covers = formalCovers(dir);
  if (covers.length) {
    const byEpic = new Map();
    const featureOf = new Map(briefs.filter((b) => b.file === "epic.brief.json").map((b) => [b.epic, b.brief.feature]));
    const inFlight = (epic) => (state.features ?? {})[featureOf.get(epic)]?.phase === "build";
    for (const b of briefs) if (b.brief.base_sha && inFlight(b.epic)) byEpic.set(b.epic, [...(byEpic.get(b.epic) ?? []), b.brief.base_sha]);
    for (const [epic, bases] of byEpic) {
      const changed = new Set(bases.flatMap((sha) => lines(git(dir, "diff", "--name-only", sha, "HEAD"))));
      for (const c of covers) {
        const hit = [...changed].filter((p) => c.covers.some((g) => matchesGlob(p, g)));
        if (hit.length) add("maintain-formal-verification-skill", "lead", `epic ${epic} changed ${hit.join(", ")}, covered by ${c.skill}; a Peer with a brief brings the check back in line`);
      }
    }
  }
  return out;
}
