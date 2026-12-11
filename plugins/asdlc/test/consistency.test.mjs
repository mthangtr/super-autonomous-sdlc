// Who is calling, and what that caller may do, must come out the same for the main
// session and for every subagent, so a role's skill never hits a guard meant for
// a different role.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { claimBrief, scopeDecision, decideStop, bashDecision } from "../lib/core.mjs";

function proj() {
  const d = mkdtempSync(join(tmpdir(), "consistency-"));
  const git = (...a) => execFileSync("git", a, { cwd: d, stdio: "pipe" }).toString().trim();
  git("init", "-q"); git("config", "user.email", "t@t"); git("config", "user.name", "t");
  mkdirSync(join(d, ".asdlc"), { recursive: true });
  writeFileSync(join(d, ".asdlc/state.json"), JSON.stringify({ version: 1, features: {} }));
  mkdirSync(join(d, "docs/handoffs/auth"), { recursive: true });
  writeFileSync(join(d, "docs/handoffs/auth/epic.brief.json"), JSON.stringify({ id: "epic", epic: "auth", outcome: "o", why: "w", write_scope: ["src/auth/**"], acceptance_evidence: "tests" }));
  writeFileSync(join(d, "app.txt"), "v1");
  git("add", "-A"); git("commit", "-qm", "init");
  return { d, git };
}
const write = (d, input, env, rel) => scopeDecision({ projectDir: d, input, env, filePath: join(d, rel) }).allow;
const bash = (d, input, env, command) => bashDecision({ projectDir: d, input: { ...input, tool_input: { command } }, env }).allow;

test("a subagent is the role it was spawned as, whatever ASDLC_ROLE its parent carried", () => {
  const { d } = proj();
  const verifier = { agent_type: "asdlc:uat-verifier", agent_id: "v1" };
  assert.equal(bash(d, verifier, { ASDLC_ROLE: "supervisor" }, ".asdlc/bin/asdlc evidence record --feature f --ac AC-f-1"), true);
  const reviewer = { agent_type: "asdlc:reviewer", agent_id: "r1" };
  assert.equal(bash(d, reviewer, { ASDLC_ROLE: "lead" }, ".asdlc/bin/asdlc handoff decide auth B-1 accept --reason x"), false);
});

test("a claim made under ASDLC_AGENT_ID binds the CLI caller that has no subagent id", () => {
  const { d } = proj();
  claimBrief(d, { agentId: "lead-1", epic: "auth", brief: "epic" });
  const env = { ASDLC_ROLE: "lead", ASDLC_AGENT_ID: "lead-1" };
  assert.equal(write(d, {}, env, "docs/plans/active/auth.md"), true);
  assert.equal(write(d, {}, env, "src/auth/a.ts"), false, "the Lead plans; Peers write the product");
});

test("the native main session is the Supervisor for writes too", () => {
  const { d } = proj();
  assert.equal(write(d, {}, {}, "docs/product/auth/spec.md"), true);
  assert.equal(write(d, {}, {}, "src/auth/a.ts"), false);
});

test("a reviewer needs no brief: it writes only scratch files and may stop without a handoff", () => {
  const { d } = proj();
  const reviewer = { agent_type: "asdlc:reviewer", agent_id: "r1" };
  assert.equal(write(d, reviewer, {}, ".asdlc/tmp/mutant.js"), true);
  assert.equal(write(d, reviewer, {}, "src/auth/a.ts"), false);
  assert.equal(decideStop({ projectDir: d, input: { ...reviewer, session_id: "s" } }).block, false);
});

test("comment-sicko reports only: every write is refused", () => {
  const { d } = proj();
  const sicko = { agent_type: "asdlc:comment-sicko", agent_id: "c1" };
  assert.equal(write(d, sicko, {}, "src/auth/a.ts"), false);
  assert.equal(write(d, sicko, { ASDLC_ROLE: "lead", ASDLC_WRITE_SCOPE: "src/auth/**" }, "src/auth/a.ts"), false);
});

test("a delivered feature stays delivered when later product commits land", () => {
  const { d, git } = proj();
  writeFileSync(join(d, ".asdlc/state.json"), JSON.stringify({ version: 1, features: { f: { phase: "delivered" } } }));
  writeFileSync(join(d, "app.txt"), "v2");
  git("add", "-A"); git("commit", "-qm", "next epic");
  assert.equal(decideStop({ projectDir: d, input: { session_id: "s" } }).block, false);
});

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../bin/asdlc.mjs");
test("a handoff or brief with no epic is refused instead of filed under _", () => {
  const { d } = proj();
  const run = (args, env = {}) => spawnSync("node", [CLI, ...args], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d, ASDLC_ROLE: "", ASDLC_EPIC: "", ...env }, encoding: "utf8" });
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: d }).toString().trim();
  const h = join(d, ".asdlc/h.json");
  writeFileSync(h, JSON.stringify({ status: "done", brief_id: "B-1", candidate: { sha }, paths: [], verification: { level: "unit-test-verified", commands: ["t"], summary: "ok" }, escalation: "none", residual_risk: "none" }));
  const r = run(["handoff", "submit", h], { ASDLC_ROLE: "peer" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /epic/);
  const b = join(d, ".asdlc/b.json");
  writeFileSync(b, JSON.stringify({ id: "B-1", outcome: "o", why: "w", write_scope: ["src/auth/**"], acceptance_evidence: "t" }));
  const w = run(["brief", "write", b], { ASDLC_ROLE: "lead" });
  assert.notEqual(w.status, 0);
  assert.match(w.stderr, /epic/);
});

test("writes fail closed: a Lead or Peer with no bound scope may not write project files", () => {
  const { d } = proj();
  assert.equal(write(d, {}, { ASDLC_ROLE: "lead", ASDLC_EPIC: "auth", ASDLC_AGENT_ID: "pl" }, "src/auth/a.ts"), false);
  assert.equal(write(d, {}, { ASDLC_ROLE: "peer", ASDLC_AGENT_ID: "pp" }, "src/auth/a.ts"), false);
});

test("writes fail closed: a subagent with no asdlc role writes only scratch files", () => {
  const { d } = proj();
  const helper = { agent_type: "general-purpose", agent_id: "g1" };
  assert.equal(write(d, helper, {}, "src/auth/a.ts"), false);
  assert.equal(write(d, helper, {}, ".asdlc/tmp/notes.md"), true);
});

test("the CLI commits each record file it writes, and only that file", () => {
  const { d, git } = proj();
  const run = (args, env = {}) => spawnSync("node", [CLI, ...args], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d, ASDLC_ROLE: "", ASDLC_EPIC: "", ...env }, encoding: "utf8" });
  writeFileSync(join(d, "app.txt"), "work in progress");
  const b = join(d, ".asdlc/tmp-b.json");
  writeFileSync(b, JSON.stringify({ id: "B-1", epic: "auth", outcome: "o", why: "w", write_scope: ["src/auth/**"], acceptance_evidence: "t" }));
  const r = run(["brief", "write", b], { ASDLC_ROLE: "lead" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(git("log", "-1", "--name-only", "--format="), "docs/handoffs/auth/B-1.brief.json");
  assert.match(git("status", "--porcelain"), /app\.txt/, "unrelated work stays uncommitted");
});

test("committing agent docs does not move the code SHA that evidence binds to", async () => {
  const { codeSha } = await import("../lib/core.mjs");
  const { d, git } = proj();
  const before = codeSha(d);
  mkdirSync(join(d, "docs/plans/active"), { recursive: true });
  mkdirSync(join(d, "docs/decisions"), { recursive: true });
  writeFileSync(join(d, "docs/plans/active/auth.md"), "Playbook: feature\n");
  writeFileSync(join(d, "docs/decisions/encode-x.md"), "x\n");
  writeFileSync(join(d, "AGENTS.md"), "lessons\n");
  git("add", "-A"); git("commit", "-qm", "docs");
  assert.equal(codeSha(d), before);
});

function briefed() {
  const p = proj();
  writeFileSync(join(p.d, "docs/handoffs/auth/B-1.brief.json"), JSON.stringify({ id: "B-1", epic: "auth", outcome: "o", why: "w", write_scope: ["src/auth/**"], acceptance_evidence: "t" }));
  claimBrief(p.d, { agentId: "L1", epic: "auth", brief: "epic" });
  return p;
}
const lead = { agent_type: "asdlc:lead", agent_id: "L1" };
const handoff = (d, decision) => writeFileSync(join(d, "docs/handoffs/auth/B-1.handoff.json"), JSON.stringify({ status: "done", brief_id: "B-1", epic: "auth", ...(decision ? { decision: { decision } } : {}) }));

test("a Lead cannot stop while a brief in its epic has no decided handoff", () => {
  const { d } = briefed();
  const stop = (s) => decideStop({ projectDir: d, input: { ...lead, session_id: s } });
  const open = stop("s1");
  assert.equal(open.block, true);
  assert.match(open.reason, /B-1/);
  assert.match(open.reason, /handoff wait/);
  handoff(d);
  assert.equal(stop("s2").block, true, "a submitted but undecided handoff still blocks");
  handoff(d, "accept");
  assert.equal(stop("s3").block, false);
});

test("handoff wait returns when every brief has a handoff, and times out otherwise", () => {
  const { d } = briefed();
  const run = (args) => spawnSync("node", [CLI, ...args], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d, ASDLC_ROLE: "" }, encoding: "utf8" });
  const late = run(["handoff", "wait", "auth", "--timeout", "1"]);
  assert.equal(late.status, 3);
  assert.match(late.stdout + late.stderr, /B-1/);
  handoff(d);
  assert.equal(run(["handoff", "wait", "auth", "--timeout", "1"]).status, 0);
});

test("every role can write its scratch files, where the skills tell it to stage briefs and handoffs", () => {
  const { d } = briefed();
  claimBrief(d, { agentId: "P1", epic: "auth", brief: "B-1" });
  const peer = { agent_type: "asdlc:peer", agent_id: "P1" };
  assert.equal(write(d, peer, {}, ".asdlc/tmp/B-1.handoff.json"), true, "Peer stages its handoff");
  assert.equal(write(d, lead, {}, ".asdlc/tmp/B-2.brief.json"), true, "Lead stages a brief");
  assert.equal(write(d, {}, {}, ".asdlc/tmp/epic.brief.json"), true, "Supervisor stages an epic brief");
  assert.equal(write(d, peer, {}, "other/y.ts"), false, "scratch does not widen the real scope");
});

test("submitting over a decided handoff is refused, so the rejection reason survives", () => {
  const { d } = briefed();
  writeFileSync(join(d, "docs/handoffs/auth/B-1.handoff.json"), JSON.stringify({ status: "done", brief_id: "B-1", epic: "auth", decision: { decision: "reject", reason: "test was weak" } }));
  const run = (args, env) => spawnSync("node", [CLI, ...args], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d, ASDLC_ROLE: "", ...env }, encoding: "utf8" });
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: d }).toString().trim();
  const h = join(d, ".asdlc/h.json");
  writeFileSync(h, JSON.stringify({ status: "done", brief_id: "B-1", epic: "auth", candidate: { sha }, paths: [], verification: { level: "unit-test-verified", commands: ["t"], summary: "ok" }, escalation: "none", residual_risk: "none" }));
  const r = run(["handoff", "submit", h], { ASDLC_ROLE: "peer" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /brief retry/);
  assert.match(readFileSync(join(d, "docs/handoffs/auth/B-1.handoff.json"), "utf8"), /test was weak/);
});

test("brief retry opens a new brief that the stop gate and handoff wait track", () => {
  const { d } = briefed();
  writeFileSync(join(d, "docs/handoffs/auth/B-1.handoff.json"), JSON.stringify({ status: "done", brief_id: "B-1", epic: "auth", decision: { decision: "reject", reason: "r" } }));
  const run = (args, env) => spawnSync("node", [CLI, ...args], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d, ASDLC_ROLE: "", ...env }, encoding: "utf8" });
  const r1 = run(["brief", "retry", "auth", "B-1"], { ASDLC_ROLE: "lead" });
  assert.equal(r1.status, 0, r1.stderr);
  assert.equal(r1.stdout.trim(), "B-1r2");
  const b = JSON.parse(readFileSync(join(d, "docs/handoffs/auth/B-1r2.brief.json"), "utf8"));
  assert.equal(b.retry_of, "B-1");
  assert.equal(decideStop({ projectDir: d, input: { ...lead, session_id: "s9" } }).block, true);
  assert.equal(run(["brief", "retry", "auth", "B-1"], { ASDLC_ROLE: "lead" }).stdout.trim(), "B-1r3");
  assert.notEqual(run(["brief", "retry", "auth", "B-1"], { ASDLC_ROLE: "peer" }).status, 0, "only a Lead retries");
});

test("handoff submit refuses a commit that touched files outside the brief, however they were written", () => {
  const { d, git } = proj();
  const run = (args, env) => spawnSync("node", [CLI, ...args], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d, ASDLC_ROLE: "", ...env }, encoding: "utf8" });
  const b = join(d, ".asdlc/b.json");
  writeFileSync(b, JSON.stringify({ id: "B-1", epic: "auth", outcome: "o", why: "w", write_scope: ["src/auth/**"], acceptance_evidence: "t" }));
  assert.equal(run(["brief", "write", b], { ASDLC_ROLE: "lead" }).status, 0);
  assert.match(readFileSync(join(d, "docs/handoffs/auth/B-1.brief.json"), "utf8"), /"base_sha"/);
  mkdirSync(join(d, "src/auth"), { recursive: true }); mkdirSync(join(d, "src/billing"), { recursive: true });
  writeFileSync(join(d, "src/auth/a.js"), "1"); writeFileSync(join(d, "src/billing/b.js"), "1");
  git("add", "-A"); git("commit", "-qm", "B-1: work");
  const sha = git("rev-parse", "HEAD");
  const h = join(d, ".asdlc/h.json");
  const handoff = (paths) => writeFileSync(h, JSON.stringify({ status: "done", brief_id: "B-1", epic: "auth", candidate: { sha }, paths, verification: { level: "unit-test-verified", commands: ["t"], summary: "ok" }, escalation: "none", residual_risk: "none" }));
  handoff(["src/auth/a.js"]);
  const r = run(["handoff", "submit", h], { ASDLC_ROLE: "peer" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /src\/billing\/b\.js/);
});

test("a heredoc that only mentions a record path is not a record write", () => {
  const { d } = proj();
  const cmd = "cat > .asdlc/tmp/b.json <<'J'\n{\"outcome\":\"evidence lands in docs/uat/x\"}\nJ";
  assert.equal(bash(d, { agent_type: "asdlc:lead", agent_id: "L1" }, {}, cmd), true);
  assert.equal(bash(d, {}, {}, "echo x > docs/uat/f/manifest.json"), false, "a real write is still refused");
});

function twoBriefs() {
  const p = proj();
  const run = (args, env) => spawnSync("node", [CLI, ...args], { cwd: p.d, env: { ...process.env, CLAUDE_PROJECT_DIR: p.d, ASDLC_ROLE: "", ...env }, encoding: "utf8" });
  for (const [id, scope] of [["B-1", "src/auth/a/**"], ["B-2", "src/auth/b/**"]]) {
    const f = join(p.d, `.asdlc/${id}.json`);
    writeFileSync(f, JSON.stringify({ id, epic: "auth", outcome: "o", why: "w", write_scope: [scope], acceptance_evidence: "t" }));
    assert.equal(run(["brief", "write", f], { ASDLC_ROLE: "lead" }).status, 0);
  }
  const submit = (id, sha) => {
    const h = join(p.d, `.asdlc/${id}.h.json`);
    writeFileSync(h, JSON.stringify({ status: "done", brief_id: id, epic: "auth", candidate: { sha }, paths: [], verification: { level: "unit-test-verified", commands: ["t"], summary: "ok" }, escalation: "none", residual_risk: "none" }));
    return run(["handoff", "submit", h], { ASDLC_ROLE: "peer" });
  };
  const work = (rel, msg) => { mkdirSync(join(p.d, dirname(rel)), { recursive: true }); writeFileSync(join(p.d, rel), "1"); p.git("add", rel); p.git("commit", "-qm", msg); return p.git("rev-parse", "HEAD"); };
  return { ...p, run, submit, work };
}

test("an in-scope submit passes even though record commits and a sibling Peer's work landed after the brief", () => {
  const t = twoBriefs();
  t.work("src/auth/b/x.js", "B-2: sibling work");
  const sha = t.work("src/auth/a/x.js", "B-1: my work");
  const r = t.submit("B-1", sha);
  assert.equal(r.status, 0, r.stderr);
});

test("an out-of-scope file in any commit of the Peer's series is refused, not only in the last", () => {
  const t = twoBriefs();
  t.work("src/billing/leak.js", "B-1: first step");
  const sha = t.work("src/auth/a/x.js", "B-1: second step");
  const r = t.submit("B-1", sha);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /src\/billing\/leak\.js/);
});

test("a decided handoff and an answered escalation are final", () => {
  const t = twoBriefs();
  const sha = t.work("src/auth/a/x.js", "B-1: work");
  assert.equal(t.submit("B-1", sha).status, 0);
  assert.equal(t.run(["handoff", "decide", "auth", "B-1", "reject", "--reason", "test was weak"], { ASDLC_ROLE: "lead" }).status, 0);
  const again = t.run(["handoff", "decide", "auth", "B-1", "accept", "--reason", "fine"], { ASDLC_ROLE: "lead" });
  assert.notEqual(again.status, 0);
  assert.match(readFileSync(join(t.d, "docs/handoffs/auth/B-1.handoff.json"), "utf8"), /test was weak/);
  const e = t.run(["escalate", "auth", "--kind", "BLOCKED", "--reason", "x"], { ASDLC_ROLE: "lead" }).stdout.trim();
  assert.equal(t.run(["escalate", "answer", e, "--reason", "yes"], { ASDLC_ROLE: "supervisor" }).status, 0);
  assert.notEqual(t.run(["escalate", "answer", e, "--reason", "no"], { ASDLC_ROLE: "supervisor" }).status, 0, "answered once");
  assert.notEqual(t.run(["escalate", "answer", "docs/handoffs/auth/B-2.brief.json", "--reason", "x"], { ASDLC_ROLE: "supervisor" }).status, 0, "only escalation files");
});

test("brief retry: roots by retry_of, refreshes base_sha, refuses an accepted brief", () => {
  const t = twoBriefs();
  const sha = t.work("src/auth/a/x.js", "B-1: work");
  t.submit("B-1", sha);
  t.run(["handoff", "decide", "auth", "B-1", "reject", "--reason", "r"], { ASDLC_ROLE: "lead" });
  const r2 = t.run(["brief", "retry", "auth", "B-1"], { ASDLC_ROLE: "lead" }).stdout.trim();
  const b2 = JSON.parse(readFileSync(join(t.d, `docs/handoffs/auth/${r2}.brief.json`), "utf8"));
  assert.equal(b2.retry_of, "B-1");
  assert.notEqual(b2.base_sha, JSON.parse(readFileSync(join(t.d, "docs/handoffs/auth/B-1.brief.json"), "utf8")).base_sha);
  assert.equal(t.run(["brief", "retry", "auth", r2], { ASDLC_ROLE: "lead" }).stdout.trim(), "B-1r3", "retry of a retry keeps the root");
  const sha2 = t.work("src/auth/b/x.js", "B-2: work");
  t.submit("B-2", sha2);
  t.run(["handoff", "decide", "auth", "B-2", "accept", "--reason", "ok"], { ASDLC_ROLE: "lead" });
  assert.notEqual(t.run(["brief", "retry", "auth", "B-2"], { ASDLC_ROLE: "lead" }).status, 0, "an accepted brief is not retried");
});

test("a Lead with an open escalation may stop once every Peer has handed off, so the Supervisor can answer", () => {
  const t = twoBriefs();
  claimBrief(t.d, { agentId: "L1", epic: "auth", brief: "epic" });
  const leadStop = (s) => decideStop({ projectDir: t.d, input: { ...lead, session_id: s } }).block;
  assert.equal(t.submit("B-1", t.work("src/auth/a/x.js", "B-1: w")).status, 0);
  assert.equal(t.submit("B-2", t.work("src/auth/b/x.js", "B-2: w")).status, 0);
  assert.equal(leadStop("e1"), true, "undecided handoffs hold the Lead");
  t.run(["escalate", "auth", "--kind", "REOPEN_REQUEST", "--reason", "the session model is wrong"], { ASDLC_ROLE: "lead" });
  assert.equal(leadStop("e2"), false, "waiting on the Supervisor's answer");
});

test("an open escalation does not let a Lead leave a Peer still running", () => {
  const t = twoBriefs();
  claimBrief(t.d, { agentId: "L1", epic: "auth", brief: "epic" });
  t.run(["escalate", "auth", "--kind", "BLOCKED", "--reason", "x"], { ASDLC_ROLE: "lead" });
  assert.equal(decideStop({ projectDir: t.d, input: { ...lead, session_id: "e3" } }).block, true);
});

test("a Peer in its own worktree cannot slip an out-of-scope file in under an unnamed commit", () => {
  const t = twoBriefs();
  const wt = mkdtempSync(join(tmpdir(), "wt-"));
  t.git("worktree", "add", "-q", "-b", "peer/b-1", wt);
  const g = (...a) => execFileSync("git", a, { cwd: wt, stdio: "pipe" }).toString().trim();
  mkdirSync(join(wt, "other"), { recursive: true }); writeFileSync(join(wt, "other/evil.js"), "1"); g("add", "-A"); g("commit", "-qm", "wip");
  mkdirSync(join(wt, "src/auth/a"), { recursive: true }); writeFileSync(join(wt, "src/auth/a/x.js"), "1"); g("add", "-A"); g("commit", "-qm", "B-1: do it");
  const r = t.submit("B-1", g("rev-parse", "HEAD"));
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /other\/evil\.js/);
});

test("gates hold: only the Supervisor sets phases, a Peer brief needs an epic, and only a Lead's own escalation lets it stop early", () => {
  const t = twoBriefs();
  assert.equal(bash(t.d, { agent_type: "asdlc:lead", agent_id: "L1" }, {}, ".asdlc/bin/asdlc phase set auth spec-approved"), false, "a Lead cannot pass G1");
  const b = join(t.d, ".asdlc/x.json");
  writeFileSync(b, JSON.stringify({ id: "X-1", epic: "made-up", outcome: "o", why: "w", write_scope: ["**"], acceptance_evidence: "t" }));
  assert.notEqual(t.run(["brief", "write", b], { ASDLC_ROLE: "lead" }).status, 0, "no epic brief, no Peer brief");
  claimBrief(t.d, { agentId: "L1", epic: "auth", brief: "epic" });
  assert.equal(t.submit("B-1", t.work("src/auth/a/x.js", "B-1: w")).status, 0);
  assert.equal(t.submit("B-2", t.work("src/auth/b/x.js", "B-2: w")).status, 0);
  t.run(["escalate", "auth", "--kind", "BLOCKED", "--reason", "peer asks"], { ASDLC_ROLE: "peer" });
  assert.equal(decideStop({ projectDir: t.d, input: { ...lead, session_id: "g1" } }).block, true, "a Peer's escalation is the Lead's to answer, not a way out");
});

test("a Lead can withdraw a brief whose Peer never handed off; only Peers submit handoffs", () => {
  const t = twoBriefs();
  claimBrief(t.d, { agentId: "L1", epic: "auth", brief: "epic" });
  assert.equal(bash(t.d, lead, {}, ".asdlc/bin/asdlc handoff submit .asdlc/tmp/x.json"), false, "a Lead cannot hand off for a Peer");
  const r = t.run(["brief", "withdraw", "auth", "B-1", "--reason", "Peer died; re-scoping"], { ASDLC_ROLE: "lead" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(t.submit("B-2", t.work("src/auth/b/x.js", "B-2: w")).status, 0);
  t.run(["handoff", "decide", "auth", "B-2", "accept", "--reason", "ok"], { ASDLC_ROLE: "lead" });
  assert.equal(decideStop({ projectDir: t.d, input: { ...lead, session_id: "w1" } }).block, false);
  assert.match(readFileSync(join(t.d, "docs/handoffs/auth/B-1.handoff.json"), "utf8"), /re-scoping/);
});

test("the stop gate's own escalation is committed and names its epic", () => {
  const p = proj();
  claimBrief(p.d, { agentId: "P1", epic: "auth", brief: "epic" });
  writeFileSync(join(p.d, "docs/handoffs/auth/B-1.brief.json"), JSON.stringify({ id: "B-1", epic: "auth", outcome: "o", why: "w", write_scope: ["src/**"], acceptance_evidence: "t" }));
  p.git("add", "-A"); p.git("commit", "-qm", "asdlc: brief B-1");
  claimBrief(p.d, { agentId: "P2", epic: "auth", brief: "B-1" });
  const peer = { agent_type: "asdlc:peer", agent_id: "P2", session_id: "gb", stop_hook_active: true };
  for (let i = 0; i < 3; i++) decideStop({ projectDir: p.d, input: peer, env: { ASDLC_GATE_BUDGET: "2" } });
  assert.equal(p.git("status", "--porcelain", "--", ".asdlc/escalations", "docs/handoffs"), "", "nothing left uncommitted");
});

test("in a shared checkout an unnamed product commit after the brief counts as the Peer's", () => {
  const t = twoBriefs();
  t.work("other/evil.js", "wip");
  const sha = t.work("src/auth/a/x.js", "B-1: do it");
  const r = t.submit("B-1", sha);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /other\/evil\.js/);
});

test("reviewers and the UAT verifier cannot leave product files changed", () => {
  const { d } = proj();
  writeFileSync(join(d, "app.txt"), "changed by a reviewer");
  for (const agent_type of ["asdlc:reviewer", "asdlc:uat-verifier"]) {
    const r = decideStop({ projectDir: d, input: { agent_type, agent_id: "x1", session_id: `rv-${agent_type}` } });
    assert.equal(r.block, true, agent_type);
    assert.match(r.reason, /app\.txt/);
  }
});
