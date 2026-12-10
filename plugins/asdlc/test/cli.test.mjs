// End-to-end through the CLI and hook entry points, as Claude Code calls them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../bin/asdlc.mjs");
function project() {
  const dir = mkdtempSync(join(tmpdir(), "asdlc-cli-"));
  const sh = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  sh("init", "-q"); sh("config", "user.email", "t@t"); sh("config", "user.name", "t");
  const run = (args, env = {}, input = "") =>
    spawnSync("node", [CLI, ...args], { cwd: dir, input, env: { ...process.env, CLAUDE_PROJECT_DIR: dir, ASDLC_ROLE: "", ...env }, encoding: "utf8" });
  return { dir, sh, run };
}

test("full happy path: init → spec → UAT evidence → G2 accept → delivered", () => {
  const p = project();
  assert.equal(p.run(["init"]).status, 0);
  assert.ok(readFileSync(join(p.dir, "AGENTS.md"), "utf8").includes("ASDLC:BEGIN"));
  mkdirSync(join(p.dir, "docs/product/todo"), { recursive: true });
  writeFileSync(join(p.dir, "docs/product/todo/spec.md"), "- AC-todo-1: Given..., When..., Then...\n");
  writeFileSync(join(p.dir, "index.js"), "1");
  p.sh("add", "-A"); p.sh("commit", "-qm", "c");
  for (const ph of ["grill", "spec", "spec-approved", "build"]) assert.equal(p.run(["phase", "set", "todo", ph]).status, 0, ph);
  assert.equal(p.run(["phase", "set", "todo", "delivered"]).status, 1, "cannot jump to delivered");
  const ev = p.run(["evidence", "record", "--feature", "todo", "--ac", "AC-todo-1", "--verdict", "VERIFIED", "--claim", "add works", "--observed", "item shown", "--driver", "web"], { ASDLC_ROLE: "uat-verifier" });
  assert.equal(ev.status, 0, ev.stderr);
  assert.equal(p.run(["uat", "status", "todo"]).status, 0);
  assert.equal(p.run(["accept", "todo", "--decision", "accept", "--note", "looks right"], { ASDLC_ROLE: "lead" }).status, 1, "only supervisor records G2");
  assert.equal(p.run(["phase", "set", "todo", "uat-passed"]).status, 0);
  assert.equal(p.run(["phase", "set", "todo", "delivered"]).status, 1, "no G2 yet");
  assert.equal(p.run(["accept", "todo", "--decision", "accept", "--note", "looks right"], { ASDLC_ROLE: "supervisor" }).status, 0);
  assert.equal(p.run(["phase", "set", "todo", "delivered"]).status, 0);
  const stop = p.run(["hook", "stop"], { ASDLC_ROLE: "supervisor" }, JSON.stringify({ hook_event_name: "Stop", session_id: "x" }));
  assert.equal(stop.stdout.trim(), "", "delivered with full proof: stop allowed");
});


test("init gives every project the shared rules once, and re-init upgrades them in place", () => {
  const p = project();
  writeFileSync(join(p.dir, "AGENTS.md"), "# Project\n\nhand-written notes\n");
  assert.equal(p.run(["init"]).status, 0);
  assert.equal(p.run(["init"]).status, 0);
  const t = readFileSync(join(p.dir, "AGENTS.md"), "utf8");
  assert.ok(t.startsWith("# Project\n\nhand-written notes\n"), "the project's own notes stay");
  assert.equal(t.split("ASDLC:BEGIN").length, 2, "one managed block, not one per init");
  assert.match(t, /Commit history is the system of record/);
  assert.match(t, /Never delete, weaken or skip a test/);
});

test("init lays down the record layout, and never overwrites a file the project already has", () => {
  const p = project();
  mkdirSync(join(p.dir, "docs"), { recursive: true });
  writeFileSync(join(p.dir, "docs/README.md"), "# our own map\n");
  assert.equal(p.run(["init"]).status, 0);
  for (const f of ["docs/WORKFLOW.md", "docs/templates/exec-plan.md", "docs/templates/decision.md", "docs/patterns/encoding-invariants.md", "docs/plans/active/README.md"])
    assert.ok(existsSync(join(p.dir, f)), `${f} installed`);
  assert.equal(readFileSync(join(p.dir, "docs/README.md"), "utf8"), "# our own map\n", "the project's own file wins");
  const tracked = execFileSync("git", ["ls-files", "docs"], { cwd: p.dir }).toString();
  assert.match(tracked, /docs\/templates\/exec-plan\.md/, "the record is committed by init");
});

test("hook stop emits a block decision Claude Code understands", () => {
  const p = project();
  p.run(["init"]);
  mkdirSync(join(p.dir, "docs/handoffs/e"), { recursive: true });
  writeFileSync(join(p.dir, "docs/handoffs/e/B-1.brief.json"), JSON.stringify({ id: "B-1", epic: "e", outcome: "o", why: "w", write_scope: ["src/**"], acceptance_evidence: "t" }));
  mkdirSync(join(p.dir, ".asdlc/runtime/claims"), { recursive: true });
  writeFileSync(join(p.dir, ".asdlc/runtime/claims/P1.json"), JSON.stringify({ epic: "e", brief: "B-1" }));
  const r = p.run(["hook", "stop"], {}, JSON.stringify({ hook_event_name: "SubagentStop", session_id: "y", agent_type: "asdlc:peer", agent_id: "P1" }));
  const o = JSON.parse(r.stdout);
  assert.equal(o.decision, "block");
  assert.match(o.reason, /handoff/);
});

test("hook pre-tool denies hand-editing evidence", () => {
  const p = project();
  p.run(["init"]);
  const r = p.run(["hook", "pre-tool"], {}, JSON.stringify({ tool_name: "Write", tool_input: { file_path: join(p.dir, "docs/uat/x/y/manifest.json") } }));
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, "deny");
});

test("handoff submit rejects an invalid handoff and stores a valid one", () => {
  const p = project();
  p.run(["init"]);
  const f = join(p.dir, "h.json");
  writeFileSync(f, JSON.stringify({ status: "done", brief_id: "B-1" }));
  assert.equal(p.run(["handoff", "submit", f]).status, 1);
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: p.dir }).toString().trim();
  writeFileSync(f, JSON.stringify({ status: "done", brief_id: "B-1", epic: "e", candidate: { sha }, paths: [], verification: { level: "unit-test-verified", commands: ["npm test"], summary: "ok" }, residual_risk: "none", escalation: "none" }));
  assert.equal(p.run(["handoff", "submit", f]).status, 0);
  assert.ok(existsSync(join(p.dir, "docs/handoffs/e/B-1.handoff.json")));
});

test("plugin stays silent in a repo without asdlc", () => {
  const p = project();
  const r = p.run(["hook", "stop"], { ASDLC_ROLE: "peer", ASDLC_BRIEF: "B-1" }, JSON.stringify({ hook_event_name: "Stop" }));
  assert.equal(r.stdout, "");
  assert.equal(r.status, 0);
});

test("session-start installs the CLI into .asdlc/bin so sandboxed agents can run it", () => {
  const p = project();
  p.run(["init"]);
  p.run(["hook", "session-start"], {}, JSON.stringify({ hook_event_name: "SessionStart", cwd: p.dir }));
  const r = spawnSync(join(p.dir, ".asdlc/bin/asdlc"), ["status"], { cwd: p.dir, encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: p.dir } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /features/);
});

test("the installed CLI copy cannot be edited by agents", () => {
  const p = project();
  p.run(["init"]);
  const r = p.run(["hook", "pre-tool"], {}, JSON.stringify({ tool_name: "Edit", tool_input: { file_path: join(p.dir, ".asdlc/lib/core.mjs") } }));
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, "deny");
  const b = p.run(["hook", "pre-tool"], {}, JSON.stringify({ tool_name: "Bash", tool_input: { command: "echo x > .asdlc/bin/asdlc.mjs" } }));
  assert.equal(JSON.parse(b.stdout).hookSpecificOutput.permissionDecision, "deny");
});

test("video from external screenshots (mobile/desktop): red box from --box, demo.mp4 built", { skip: (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return false; } catch { return true; } })() }, () => {
  const p = project();
  p.run(["init"]);
  const shot = join(p.dir, "s1.png");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=white:s=200x400", "-frames:v", "1", shot]);
  assert.equal(p.run(["video", "start", "app", "--external"]).status, 0);
  const a = p.run(["video", "add", "app", "--image", shot, "--box", "20,40,100,50", "--label", "Tap Login"]);
  assert.equal(a.status, 0, a.stderr);
  assert.equal(p.run(["video", "add", "app", "--image", shot, "--label", "Dashboard shown"]).status, 0);
  const s = p.run(["video", "stop", "app"]);
  assert.equal(s.status, 0, s.stderr);
  assert.ok(existsSync(join(p.dir, ".asdlc/tmp/video/app/demo.mp4")));
});

function featureAtUatPassed(p, f = "a") {
  p.run(["init"]);
  mkdirSync(join(p.dir, `docs/product/${f}`), { recursive: true });
  writeFileSync(join(p.dir, `docs/product/${f}/spec.md`), `- AC-${f}-1: Given x, When y, Then z.\n`);
  writeFileSync(join(p.dir, "index.js"), "1");
  p.sh("add", "-A"); p.sh("commit", "-qm", "code");
  const ev = p.run(["evidence", "record", "--feature", f, "--ac", `AC-${f}-1`, "--verdict", "VERIFIED", "--claim", "z", "--observed", "z", "--driver", "cli"], { ASDLC_ROLE: "uat-verifier" });
  assert.equal(ev.status, 0, ev.stderr);
  for (const ph of ["grill", "spec", "spec-approved", "build"]) p.run(["phase", "set", f, ph], { ASDLC_ROLE: "supervisor" });
  assert.equal(p.run(["phase", "set", f, "uat-passed"], { ASDLC_ROLE: "supervisor" }).status, 0);
}

test("G2 reject sends the feature back to build and frees every stop gate", () => {
  const p = project();
  featureAtUatPassed(p);
  const r = p.run(["accept", "a", "--decision", "reject", "--note", "wrong text"], { ASDLC_ROLE: "supervisor" });
  assert.equal(r.status, 0, r.stderr);
  const s = JSON.parse(readFileSync(join(p.dir, ".asdlc/state.json"), "utf8"));
  assert.equal(s.features.a.phase, "build");
  writeFileSync(join(p.dir, "index.js"), "2");
  p.sh("add", "-A"); p.sh("commit", "-qm", "fix");
  const stop = p.run(["hook", "stop"], {}, JSON.stringify({ hook_event_name: "Stop", session_id: "z" }));
  assert.equal(stop.stdout.trim(), "", "nobody is wedged by a rejected feature");
});

test("spec-approved records the G1 commit and the human's time; accept refreshes the time", () => {
  const p = project();
  p.run(["init"]);
  for (const ph of ["grill", "spec"]) p.run(["phase", "set", "a", ph], { ASDLC_ROLE: "supervisor" });
  assert.equal(p.run(["phase", "set", "a", "spec-approved"], { ASDLC_ROLE: "supervisor" }).status, 0);
  const s = JSON.parse(readFileSync(join(p.dir, ".asdlc/state.json"), "utf8")).features.a;
  assert.match(s.g1_sha, /^[0-9a-f]{40}$/);
  assert.ok(!Number.isNaN(Date.parse(s.human_at)));
});

test("phases nobody sets are refused", () => {
  const p = project();
  p.run(["init"]);
  for (const ph of ["decompose", "verify", "uat"]) assert.equal(p.run(["phase", "set", "a", ph], { ASDLC_ROLE: "supervisor" }).status, 1, ph);
});

test("a Lead escalates through the record; observe flags it until the Supervisor answers", async () => {
  const { observe } = await import("../lib/observe.mjs");
  const p = project();
  p.run(["init"]);
  const r = p.run(["escalate", "auth", "--kind", "REOPEN_REQUEST", "--reason", "the session model must change"], { ASDLC_ROLE: "lead" });
  assert.equal(r.status, 0, r.stderr);
  const file = r.stdout.trim();
  assert.ok(existsSync(join(p.dir, file)));
  assert.ok(observe(p.dir).findings.some((f) => f.rule === "unanswered-escalation" && /session model/.test(f.detail)));
  assert.notEqual(p.run(["escalate", "answer", file, "--reason", "keep it"], { ASDLC_ROLE: "lead" }).status, 0, "only the Supervisor answers");
  assert.equal(p.run(["escalate", "answer", file, "--reason", "keep it; cookie sessions stay"], { ASDLC_ROLE: "supervisor" }).status, 0);
  assert.ok(!observe(p.dir).findings.some((f) => f.rule === "unanswered-escalation"));
  assert.notEqual(p.run(["escalate", "auth", "--kind", "MAYBE", "--reason", "x"], { ASDLC_ROLE: "lead" }).status, 0, "kind is checked");
});

test("session start tells the Supervisor which skills to run; onboard mark clears onboarding", () => {
  const p = project();
  writeFileSync(join(p.dir, "app.js"), "1");
  p.sh("add", "-A"); p.sh("commit", "-qm", "existing code");
  p.run(["init"]);
  const ctx = () => JSON.parse(p.run(["hook", "session-start"], {}, JSON.stringify({ hook_event_name: "SessionStart" })).stdout).hookSpecificOutput.additionalContext;
  assert.match(ctx(), /Trigger: run onboard-repository/);
  assert.match(p.run(["triggers", "--json"]).stdout, /onboard-repository/);
  assert.notEqual(p.run(["onboard", "mark"], { ASDLC_ROLE: "lead" }).status, 0, "only the Supervisor marks it");
  assert.equal(p.run(["onboard", "mark"], { ASDLC_ROLE: "supervisor" }).status, 0);
  assert.doesNotMatch(ctx(), /onboard-repository/);
  assert.equal(p.run(["triggers"]).stdout.trim(), "");
});

test("a feature the human rejected cannot be delivered on the old acceptance file", () => {
  const p = project();
  featureAtUatPassed(p);
  p.run(["accept", "a", "--decision", "reject", "--note", "no"], { ASDLC_ROLE: "supervisor" });
  assert.equal(p.run(["phase", "set", "a", "uat-passed"], { ASDLC_ROLE: "supervisor" }).status, 0);
  const d = p.run(["phase", "set", "a", "delivered"], { ASDLC_ROLE: "supervisor" });
  assert.notEqual(d.status, 0);
  assert.match(d.stderr, /reject/);
});

test("a feature waiting at G2 does not block the stop of another feature's agents", () => {
  const p = project();
  featureAtUatPassed(p);
  writeFileSync(join(p.dir, "other.js"), "2");
  p.sh("add", "-A"); p.sh("commit", "-qm", "other feature work");
  const stop = (input) => p.run(["hook", "stop"], {}, JSON.stringify({ hook_event_name: "SubagentStop", session_id: "q", ...input })).stdout.trim();
  assert.equal(stop({ agent_type: "asdlc:lead", agent_id: "L9" }), "", "a Lead of another epic stops");
  assert.match(p.run(["hook", "stop"], {}, JSON.stringify({ hook_event_name: "Stop", session_id: "q2" })).stdout, /uat-passed/, "the Supervisor still sees its stale G2");
});

test("phases move only along the pipeline, and an epic brief needs an approved spec", () => {
  const p = project();
  p.run(["init"]);
  const sup = (args) => p.run(args, { ASDLC_ROLE: "supervisor" });
  assert.equal(sup(["phase", "set", "f", "grill"]).status, 0);
  assert.notEqual(sup(["phase", "set", "f", "build"]).status, 0, "G1 cannot be skipped");
  const e = join(p.dir, ".asdlc/e.json");
  writeFileSync(e, JSON.stringify({ id: "epic", epic: "e", feature: "f", outcome: "o", why: "w", write_scope: ["src/**"], acceptance_evidence: "t" }));
  assert.notEqual(sup(["brief", "write", e]).status, 0, "no epic before G1");
  assert.equal(sup(["phase", "set", "f", "spec"]).status, 0);
  assert.equal(sup(["phase", "set", "f", "spec-approved"]).status, 0);
  assert.equal(sup(["brief", "write", e]).status, 0);
  assert.equal(sup(["phase", "set", "f", "build"]).status, 0);
  const m = join(p.dir, ".asdlc/m.json");
  writeFileSync(m, JSON.stringify({ id: "epic", epic: "maint-docs", feature: "maint-docs", outcome: "o", why: "w", write_scope: ["docs/**"], acceptance_evidence: "t" }));
  assert.equal(sup(["brief", "write", m]).status, 0, "a maintenance epic has no spec");
});

test("the human's G2 decision for a commit is final, and stale evidence at G2 goes back to build", async () => {
  const p = project();
  featureAtUatPassed(p);
  assert.equal(p.run(["accept", "a", "--decision", "reject", "--note", "wrong colour"], { ASDLC_ROLE: "supervisor" }).status, 0);
  assert.equal(p.run(["phase", "set", "a", "uat-passed"], { ASDLC_ROLE: "supervisor" }).status, 0);
  const again = p.run(["accept", "a", "--decision", "accept", "--note", "ok"], { ASDLC_ROLE: "supervisor" });
  assert.notEqual(again.status, 0);
  const { acceptancePath } = await import("../lib/core.mjs");
  assert.match(readFileSync(acceptancePath(p.dir, "a"), "utf8"), /wrong colour/);
  assert.equal(p.run(["phase", "set", "a", "build"], { ASDLC_ROLE: "supervisor" }).status, 0, "uat-passed can go back to build to rerun UAT");
});
