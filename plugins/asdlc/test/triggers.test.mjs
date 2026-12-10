// Triggers the record can answer are computed by code, so a restored skill runs
// when its condition holds and stays quiet on an ordinary run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { computeTriggers } from "../lib/triggers.mjs";
import { addLesson } from "../lib/learn.mjs";

function repo({ code = false } = {}) {
  const d = mkdtempSync(join(tmpdir(), "triggers-"));
  const git = (...a) => execFileSync("git", a, { cwd: d, stdio: "pipe" }).toString().trim();
  git("init", "-q"); git("config", "user.email", "t@t"); git("config", "user.name", "t");
  mkdirSync(join(d, ".asdlc"), { recursive: true });
  writeFileSync(join(d, ".asdlc/state.json"), JSON.stringify({ version: 1, features: {} }));
  writeFileSync(join(d, "AGENTS.md"), "# Agents\n");
  if (code) writeFileSync(join(d, "app.js"), "1");
  git("add", "-A"); git("commit", "-qm", "init");
  const state = (s) => { writeFileSync(join(d, ".asdlc/state.json"), JSON.stringify({ version: 1, ...s })); };
  const put = (rel, text) => { mkdirSync(dirname(join(d, rel)), { recursive: true }); writeFileSync(join(d, rel), text); };
  const commit = (rel, text, msg = "c") => { put(rel, text); git("add", "-A"); git("commit", "-qm", msg); return git("rev-parse", "HEAD"); };
  return { d, git, state, put, commit };
}
const fired = (d, skill, opts) => computeTriggers(d, opts).some((t) => t.skill === skill);

test("a fresh greenfield init has no triggers", () => {
  const { d } = repo();
  assert.deepEqual(computeTriggers(d), []);
});

test("onboard-repository: fires when the repo already has code and was never onboarded", () => {
  const { d } = repo({ code: true });
  assert.ok(fired(d, "onboard-repository"));
});
test("onboard-repository: quiet once onboarded", () => {
  const { d, state } = repo({ code: true });
  state({ onboarded: "2026-12-10T00:00:00Z", features: {} });
  assert.ok(!fired(d, "onboard-repository"));
});

test("recall: fires when a feature is mid-flight", () => {
  const { d, state } = repo();
  state({ features: { a: { phase: "build" } } });
  assert.ok(fired(d, "recall"));
});
test("recall: quiet when every feature is new or delivered", () => {
  const { d, state } = repo();
  state({ features: { a: { phase: "grill" }, b: { phase: "delivered" } } });
  assert.ok(!fired(d, "recall"));
});

test("ketchup: fires when product commits landed after the human last answered", () => {
  const { d, state, commit } = repo();
  state({ features: { a: { phase: "build", human_at: "2000-01-01T00:00:00Z", human_sha: execFileSync("git", ["rev-parse", "HEAD"], { cwd: d }).toString().trim() } } });
  commit("src/x.js", "1");
  assert.ok(fired(d, "ketchup"));
});
test("ketchup: quiet when only the record changed since the human answered", () => {
  const { d, state, commit } = repo();
  state({ features: { a: { phase: "build", human_at: "2000-01-01T00:00:00Z", human_sha: execFileSync("git", ["rev-parse", "HEAD"], { cwd: d }).toString().trim() } } });
  commit("docs/plans/active/a.md", "plan");
  assert.ok(!fired(d, "ketchup"));
});

test("ketchup-video: fires at uat-passed when the feature spans two epics", () => {
  const { d, git, state, put } = repo();
  state({ features: { a: { phase: "uat-passed", g1_sha: git("rev-parse", "HEAD") } } });
  for (const e of ["e1", "e2"]) put(`docs/handoffs/${e}/epic.brief.json`, JSON.stringify({ id: "epic", epic: e, feature: "a" }));
  assert.ok(fired(d, "ketchup-video"));
});
test("ketchup-video: quiet for one epic and few commits", () => {
  const { d, git, state, put, commit } = repo();
  const g1 = git("rev-parse", "HEAD");
  put("docs/handoffs/e1/epic.brief.json", JSON.stringify({ id: "epic", epic: "e1", feature: "a" }));
  commit("src/x.js", "1");
  state({ features: { a: { phase: "uat-passed", g1_sha: g1 } } });
  assert.ok(!fired(d, "ketchup-video"));
});

test("no-prose: fires when a lessons section reaches 10 lines", () => {
  const { d } = repo();
  for (let i = 0; i < 10; i++) addLesson(d, { section: "Testing", lesson: `Lesson number ${i}` });
  assert.ok(fired(d, "no-prose"));
});
test("no-prose: quiet below 10 lines", () => {
  const { d } = repo();
  for (let i = 0; i < 9; i++) addLesson(d, { section: "Testing", lesson: `Lesson number ${i}` });
  assert.ok(!fired(d, "no-prose"));
});

test("maintain-formal-verification-skill: fires for the Lead when the epic's diff touches covered code", () => {
  const { d, put, commit, git, state } = repo();
  state({ features: { a: { phase: "build" } } });
  put(".claude/skills/verify-formal-queue/SKILL.md", '---\nname: verify-formal-queue\ndescription: "Use when …"\ncovers: ["src/queue/**"]\n---\n# q\n');
  const base = commit("docs/x.md", "x");
  put("docs/handoffs/e1/epic.brief.json", JSON.stringify({ id: "epic", epic: "e1", feature: "a" }));
  put("docs/handoffs/e1/B-1.brief.json", JSON.stringify({ id: "B-1", epic: "e1", base_sha: base, write_scope: ["src/**"] }));
  commit("src/queue/retry.js", "1");
  const t = computeTriggers(d, { role: "lead" }).find((x) => x.skill === "maintain-formal-verification-skill");
  assert.ok(t);
  assert.equal(t.role, "lead");
  assert.ok(!fired(d, "maintain-formal-verification-skill", { role: "supervisor" }), "role filter");
  git("status");
});
test("maintain-formal-verification-skill: quiet when the diff misses covered code", () => {
  const { d, put, commit } = repo();
  put(".claude/skills/verify-formal-queue/SKILL.md", '---\nname: verify-formal-queue\ncovers: ["src/queue/**"]\n---\n');
  const base = commit("docs/x.md", "x");
  put("docs/handoffs/e1/B-1.brief.json", JSON.stringify({ id: "B-1", epic: "e1", base_sha: base, write_scope: ["src/**"] }));
  commit("src/ui/button.js", "1");
  assert.ok(!fired(d, "maintain-formal-verification-skill", { role: "lead" }));
});

test("onboard-repository: a repo that was empty at init never asks to be onboarded later", async () => {
  const { spawnSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const CLI = join(dirname(fileURLToPath(import.meta.url)), "../bin/asdlc.mjs");
  const d = mkdtempSync(join(tmpdir(), "green-"));
  execFileSync("git", ["init", "-q"], { cwd: d });
  spawnSync("node", [CLI, "init"], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d, ASDLC_ROLE: "" } });
  writeFileSync(join(d, "app.js"), "1");
  execFileSync("git", ["add", "-A"], { cwd: d }); execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "first feature"], { cwd: d });
  assert.ok(!fired(d, "onboard-repository"));
});

test("ketchup: quiet right after G1 in the same second, and for delivered features", () => {
  const { d, git, state, commit } = repo();
  commit("docs/product/a/spec.md", "spec");
  state({ features: { a: { phase: "spec-approved", human_at: new Date().toISOString(), human_sha: git("rev-parse", "HEAD") } } });
  assert.ok(!fired(d, "ketchup"), "nothing landed since the answer");
  commit("src/x.js", "1");
  assert.ok(fired(d, "ketchup"));
  state({ features: { a: { phase: "delivered", human_at: "2000-01-01T00:00:00Z", human_sha: git("rev-parse", "HEAD~1") } } });
  assert.ok(!fired(d, "ketchup"), "a delivered feature has nothing to catch up on");
});

test("maintain-formal-verification-skill: only for epics still in flight; bad covers never crash", () => {
  const { d, put, commit, state } = repo();
  put(".claude/skills/verify-formal-q/SKILL.md", '---\nname: verify-formal-q\ncovers: ["src/q/**", 1]\n---\n');
  const base = commit("docs/x.md", "x");
  put("docs/handoffs/e1/epic.brief.json", JSON.stringify({ id: "epic", epic: "e1", feature: "a" }));
  put("docs/handoffs/e1/B-1.brief.json", JSON.stringify({ id: "B-1", epic: "e1", base_sha: base, write_scope: ["src/**"] }));
  commit("src/q/retry.js", "1");
  state({ features: { a: { phase: "build" } } });
  assert.ok(fired(d, "maintain-formal-verification-skill", { role: "lead" }));
  state({ features: { a: { phase: "delivered" } } });
  assert.ok(!fired(d, "maintain-formal-verification-skill", { role: "lead" }), "a delivered feature's epic is done");
});
