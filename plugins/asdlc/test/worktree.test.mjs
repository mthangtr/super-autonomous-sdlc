// Peers work in parallel git worktrees and commit per brief. The record
// (.asdlc, docs/handoffs, docs/uat) lives in the main worktree so every agent
// sees one source of truth; code paths are judged relative to the agent's worktree.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { recordRoot, claimBrief, scopeDecision, decideStop } from "../lib/core.mjs";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../bin/asdlc.mjs");

function setup() {
  const main = realpathSync(mkdtempSync(join(tmpdir(), "wt-main-")));
  const git = (cwd, ...a) => execFileSync("git", a, { cwd, stdio: "pipe" }).toString().trim();
  git(main, "init", "-q"); git(main, "config", "user.email", "t@t"); git(main, "config", "user.name", "t");
  mkdirSync(join(main, ".asdlc")); writeFileSync(join(main, ".asdlc/state.json"), JSON.stringify({ version: 1, features: {} }));
  mkdirSync(join(main, "docs/handoffs/auth"), { recursive: true });
  writeFileSync(join(main, "docs/handoffs/auth/B-1.brief.json"), JSON.stringify({ id: "B-1", epic: "auth", outcome: "o", why: "w", write_scope: ["src/auth/**"], acceptance_evidence: "t" }));
  mkdirSync(join(main, "src/auth"), { recursive: true }); writeFileSync(join(main, "src/auth/a.js"), "1");
  writeFileSync(join(main, ".gitignore"), ".asdlc/runtime/\n");
  git(main, "add", "-A"); git(main, "commit", "-qm", "init");
  const wt = join(dirname(main), `wt-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  git(main, "worktree", "add", "-q", wt, "-b", "peer/b-1");
  return { main, wt, git };
}

test("recordRoot of a linked worktree is the main worktree", () => {
  const { main, wt } = setup();
  assert.equal(recordRoot(wt), main);
  assert.equal(recordRoot(main), main);
});

test("a peer in a worktree claims, is scoped, and is gated against the main record", () => {
  const { main, wt } = setup();
  claimBrief(wt, { agentId: "p1", epic: "auth", brief: "B-1" });
  assert.ok(existsSync(join(main, ".asdlc/runtime/claims/p1.json")), "claim lands in the main record");
  const peer = { agent_type: "asdlc:peer", agent_id: "p1" };
  assert.equal(scopeDecision({ projectDir: wt, input: peer, filePath: join(wt, "src/auth/a.js") }).allow, true);
  assert.equal(scopeDecision({ projectDir: wt, input: peer, filePath: join(wt, "src/billing/b.js") }).allow, false);
  assert.equal(decideStop({ projectDir: wt, input: { ...peer, session_id: "s" } }).block, true);
});

test("handoff submit from a worktree writes to the main record and needs a real commit", () => {
  const { main, wt, git } = setup();
  const run = (args, env = {}) => spawnSync("node", [CLI, ...args], { cwd: wt, encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: wt, ASDLC_ROLE: "", ...env } });
  const h = (sha) => JSON.stringify({ status: "done", brief_id: "B-1", epic: "auth", candidate: { branch: "peer/b-1", sha }, paths: ["src/auth/a.js"], verification: { level: "unit-test-verified", commands: ["t"], summary: "ok" }, residual_risk: "none", escalation: "none" });
  writeFileSync(join(wt, "src/auth/a.js"), "2");
  const f = join(tmpdir(), `h-${Date.now()}.json`);
  writeFileSync(f, h("deadbeef"));
  assert.equal(run(["handoff", "submit", f]).status, 1, "unknown SHA is refused");
  writeFileSync(f, h(git(wt, "rev-parse", "HEAD")));
  const dirty = run(["handoff", "submit", f]);
  assert.equal(dirty.status, 1, "uncommitted changes in the brief's paths are refused: commit per task");
  assert.match(dirty.stderr, /commit/);
  git(wt, "commit", "-qam", "B-1: change a");
  writeFileSync(f, h(git(wt, "rev-parse", "HEAD")));
  const ok = run(["handoff", "submit", f]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.ok(existsSync(join(main, "docs/handoffs/auth/B-1.handoff.json")));
});

test("init turns a plain folder into a git repo with a first commit", () => {
  const d = realpathSync(mkdtempSync(join(tmpdir(), "plain-")));
  const r = spawnSync("node", [CLI, "init"], { cwd: d, encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: d } });
  assert.equal(r.status, 0, r.stderr);
  const log = execFileSync("git", ["log", "--oneline"], { cwd: d }).toString();
  assert.match(log, /asdlc: init/);
});

test("hook judges a worktree write by the file's own worktree, even when CLAUDE_PROJECT_DIR is the main checkout", () => {
  const { main, wt } = setup();
  claimBrief(wt, { agentId: "p9", epic: "auth", brief: "B-1" });
  const input = { tool_name: "Write", agent_type: "asdlc:peer", agent_id: "p9", cwd: wt, tool_input: { file_path: join(wt, "src/auth/a.js") } };
  const r = spawnSync("node", [CLI, "hook", "pre-tool"], { cwd: main, input: JSON.stringify(input), encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: main, ASDLC_ROLE: "" } });
  assert.equal(r.stdout.trim(), "", `in-scope worktree write must be allowed, got: ${r.stdout}`);
  const out = { ...input, tool_input: { file_path: join(wt, "src/billing/b.js") } };
  const r2 = spawnSync("node", [CLI, "hook", "pre-tool"], { cwd: main, input: JSON.stringify(out), encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: main, ASDLC_ROLE: "" } });
  assert.match(r2.stdout, /deny/);
});

test("handoff submit checks uncommitted changes in the caller's worktree even when CLAUDE_PROJECT_DIR is main", () => {
  const { main, wt, git } = setup();
  writeFileSync(join(wt, "src/auth/a.js"), "dirty");
  const f = join(tmpdir(), `h2-${Date.now()}.json`);
  writeFileSync(f, JSON.stringify({ status: "done", brief_id: "B-1", epic: "auth", candidate: { sha: git(wt, "rev-parse", "HEAD") }, paths: ["src/auth/a.js"], verification: { level: "unit-test-verified", commands: ["t"], summary: "ok" }, residual_risk: "none", escalation: "none" }));
  const r = spawnSync("node", [CLI, "handoff", "submit", f], { cwd: wt, encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: main, ASDLC_ROLE: "" } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /uncommitted/);
});
