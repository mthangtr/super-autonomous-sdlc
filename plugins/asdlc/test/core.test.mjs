// Tests encode the product contract: done means UAT evidence, scopes, stop gates.
// Each test names the rule it protects so a failure says which promise broke.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import {
  validate,
  specAcceptanceIds,
  recordEvidence,
  uatStatus,
  decideStop,
  scopeDecision,
  resolveRole,
  claimBrief,
} from "../lib/core.mjs";

// A native Peer subagent that claimed brief `id` of `epic` with `scope`.
function peerOn(dir, epic, id, scope = ["src/auth/**"]) {
  mkdirSync(join(dir, "docs/handoffs", epic), { recursive: true });
  writeFileSync(join(dir, "docs/handoffs", epic, `${id}.brief.json`), JSON.stringify({ id, epic, outcome: "o", why: "w", write_scope: scope, acceptance_evidence: "t" }));
  claimBrief(dir, { agentId: "P1", epic, brief: id });
  return { agent_type: "asdlc:peer", agent_id: "P1" };
}

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "asdlc-"));
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" }).toString().trim();
  git("init", "-q");
  git("config", "user.email", "t@t");
  git("config", "user.name", "t");
  mkdirSync(join(dir, ".asdlc"), { recursive: true });
  writeFileSync(join(dir, ".asdlc/state.json"), JSON.stringify({ version: 1, features: {} }));
  mkdirSync(join(dir, "docs/product/login"), { recursive: true });
  writeFileSync(
    join(dir, "docs/product/login/spec.md"),
    "# Login\n\n## Acceptance criteria\n\n- AC-login-1: Given a user, When they log in, Then they see the dashboard.\n- AC-login-2: Given a wrong password, When they log in, Then they see an error.\n",
  );
  writeFileSync(join(dir, "app.txt"), "v1");
  git("add", "-A");
  git("commit", "-qm", "init");
  return { dir, git, sha: () => git("rev-parse", "HEAD") };
}

const goodHandoff = {
  status: "done",
  brief_id: "B-1",
  candidate: { branch: "feat/x", sha: "abc1234" },
  paths: ["src/a.ts"],
  verification: { level: "unit-test-verified", commands: ["npm test"], summary: "12 passed" },
  residual_risk: "none known",
  escalation: "none",
};

test("handoff schema: a complete handoff validates", () => {
  assert.deepEqual(validate("handoff", goodHandoff), []);
});

test("handoff schema: missing verification is rejected (no done without proof)", () => {
  const { verification, ...bad } = goodHandoff;
  assert.ok(validate("handoff", bad).some((e) => e.includes("verification")));
});

test("handoff schema: unknown verification level is rejected", () => {
  const bad = { ...goodHandoff, verification: { ...goodHandoff.verification, level: "looks-fine" } };
  assert.ok(validate("handoff", bad).length > 0);
});

test("handoff schema: failed handoff must classify its failure", () => {
  const bad = { ...goodHandoff, status: "failed" };
  assert.ok(validate("handoff", bad).some((e) => e.includes("failure_class")));
});

test("brief schema: write_scope and acceptance_evidence are required", () => {
  const errs = validate("brief", { id: "B-1", outcome: "x", why: "y" });
  assert.ok(errs.some((e) => e.includes("write_scope")));
  assert.ok(errs.some((e) => e.includes("acceptance_evidence")));
});

test("spec: acceptance ids are read from the spec", () => {
  const { dir } = repo();
  assert.deepEqual(specAcceptanceIds(dir, "login"), ["AC-login-1", "AC-login-2"]);
});

test("UAT: only the uat-verifier role may record evidence", () => {
  const { dir } = repo();
  assert.throws(
    () => recordEvidence(dir, { role: "peer", feature: "login", ac: "AC-login-1", verdict: "VERIFIED", claim: "c", observed: "o", driver: "web" }),
    /uat-verifier/,
  );
});

test("UAT: evidence is bound to HEAD and a feature is complete only when every AC is VERIFIED", () => {
  const r = repo();
  const rec = (ac, verdict) =>
    recordEvidence(r.dir, { role: "uat-verifier", agentId: "v1", feature: "login", ac, verdict, claim: "c", observed: "o", driver: "web" });
  rec("AC-login-1", "VERIFIED");
  assert.equal(uatStatus(r.dir, "login").complete, false, "one AC missing");
  rec("AC-login-2", "INCONCLUSIVE");
  assert.equal(uatStatus(r.dir, "login").complete, false, "INCONCLUSIVE is not a pass");
  rec("AC-login-2", "VERIFIED");
  const s = uatStatus(r.dir, "login");
  assert.equal(s.complete, true);
  assert.equal(s.sha, r.sha());
});

test("UAT: a new commit invalidates old evidence", () => {
  const r = repo();
  for (const ac of ["AC-login-1", "AC-login-2"])
    recordEvidence(r.dir, { role: "uat-verifier", agentId: "v1", feature: "login", ac, verdict: "VERIFIED", claim: "c", observed: "o", driver: "web" });
  writeFileSync(join(r.dir, "app.txt"), "v2");
  r.git("commit", "-qam", "change");
  assert.equal(uatStatus(r.dir, "login").complete, false);
});

test("UAT: artifacts are checksummed so a later edit is detected", () => {
  const r = repo();
  writeFileSync(join(r.dir, "shot.png"), "pixels");
  recordEvidence(r.dir, { role: "uat-verifier", agentId: "v1", feature: "login", ac: "AC-login-1", verdict: "VERIFIED", claim: "c", observed: "o", driver: "web", artifacts: ["shot.png"] });
  recordEvidence(r.dir, { role: "uat-verifier", agentId: "v1", feature: "login", ac: "AC-login-2", verdict: "VERIFIED", claim: "c", observed: "o", driver: "web" });
  assert.equal(uatStatus(r.dir, "login").complete, true);
  const manifest = uatStatus(r.dir, "login").manifestPath;
  const stored = JSON.parse(readFileSync(manifest, "utf8")).records["AC-login-1"].artifacts[0].path;
  writeFileSync(join(r.dir, stored), "tampered");
  const s = uatStatus(r.dir, "login");
  assert.equal(s.complete, false);
  assert.ok(s.problems.some((p) => p.includes("checksum")));
});

test("role: native subagent type maps to a role; env overrides", () => {
  assert.equal(resolveRole({ agent_type: "asdlc:peer" }, {}), "peer");
  assert.equal(resolveRole({ agent_type: "asdlc:uat-verifier" }, {}), "uat-verifier");
  assert.equal(resolveRole({}, { ASDLC_ROLE: "lead" }), "lead");
  assert.equal(resolveRole({ agent_type: "general-purpose" }, {}), null);
});

test("stop gate: inactive outside an asdlc project (plugin must not disturb other work)", () => {
  const dir = mkdtempSync(join(tmpdir(), "plain-"));
  assert.equal(decideStop({ projectDir: dir, input: { hook_event_name: "Stop" }, env: { ASDLC_ROLE: "peer" } }).block, false);
});

test("stop gate: a peer cannot stop without a valid handoff for its brief", () => {
  const r = repo();
  const peer = peerOn(r.dir, "login", "B-1");
  const d1 = decideStop({ projectDir: r.dir, input: { ...peer, hook_event_name: "Stop", session_id: "s1" } });
  assert.equal(d1.block, true);
  assert.match(d1.reason, /submit_handoff|handoff/);
  mkdirSync(join(r.dir, "docs/handoffs/login"), { recursive: true });
  writeFileSync(join(r.dir, "docs/handoffs/login/B-1.handoff.json"), JSON.stringify(goodHandoff));
  const d2 = decideStop({ projectDir: r.dir, input: { ...peer, hook_event_name: "Stop", session_id: "s1" } });
  assert.equal(d2.block, false);
});

test("stop gate: a feature claimed uat-passed needs complete UAT at the current SHA", () => {
  const r = repo();
  const state = { version: 1, features: { login: { phase: "uat-passed" } } };
  writeFileSync(join(r.dir, ".asdlc/state.json"), JSON.stringify(state));
  const env = { ASDLC_ROLE: "supervisor" };
  const d = decideStop({ projectDir: r.dir, input: { hook_event_name: "Stop", session_id: "s2" }, env });
  assert.equal(d.block, true);
  assert.match(d.reason, /AC-login-1/);
});

test("stop gate: after the loop budget the gate escalates instead of blocking forever", () => {
  const r = repo();
  const peer = peerOn(r.dir, "login", "B-9");
  const env = { ASDLC_GATE_BUDGET: "2" };
  const call = () => decideStop({ projectDir: r.dir, input: { ...peer, hook_event_name: "Stop", session_id: "s3", stop_hook_active: true }, env });
  assert.equal(call().block, true);
  assert.equal(call().block, true);
  const third = call();
  assert.equal(third.block, false);
  assert.equal(third.escalated, true);
  const esc = join(r.dir, "docs/handoffs/login/B-9.handoff.json");
  assert.ok(existsSync(esc), "an escalation handoff is written for the level above");
  assert.equal(JSON.parse(readFileSync(esc, "utf8")).escalation, "BLOCKED");
});

test("scope: a peer may write inside its write_scope only", () => {
  const r = repo();
  const input = peerOn(r.dir, "login", "B-1", ["src/auth/**", "test/auth/**"]);
  assert.equal(scopeDecision({ projectDir: r.dir, input, filePath: join(r.dir, "src/auth/login.ts") }).allow, true);
  assert.equal(scopeDecision({ projectDir: r.dir, input, filePath: join(r.dir, "src/billing/pay.ts") }).allow, false);
});

test("scope: nobody but the uat-verifier tool path writes evidence directly", () => {
  const r = repo();
  const env = { ASDLC_ROLE: "lead" };
  const d = scopeDecision({ projectDir: r.dir, env, filePath: join(r.dir, "docs/uat/login/abc/manifest.json") });
  assert.equal(d.allow, false);
});

test("scope: supervisor writes only product docs and decisions", () => {
  const r = repo();
  const env = { ASDLC_ROLE: "supervisor" };
  assert.equal(scopeDecision({ projectDir: r.dir, env, filePath: join(r.dir, "docs/product/login/spec.md") }).allow, true);
  assert.equal(scopeDecision({ projectDir: r.dir, env, filePath: join(r.dir, "src/app.ts") }).allow, false);
});

test("andon: when raised, spawning is refused", async () => {
  const { andonRaised } = await import("../lib/core.mjs");
  const r = repo();
  assert.equal(andonRaised(r.dir), false);
  writeFileSync(join(r.dir, ".asdlc/andon"), "stop: flaky env");
  assert.equal(andonRaised(r.dir), true);
});

test("an epic brief names its feature; a Peer brief does not need to", () => {
  const base = { outcome: "o", why: "w", write_scope: ["src/**"], acceptance_evidence: "t" };
  assert.ok(validate("brief", { ...base, id: "epic", epic: "e" }).some((m) => /feature/.test(m)));
  assert.deepEqual(validate("brief", { ...base, id: "epic", epic: "e", feature: "f" }), []);
  assert.deepEqual(validate("brief", { ...base, id: "B-1", epic: "e" }), []);
});
