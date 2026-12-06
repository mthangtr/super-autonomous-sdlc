// Protocol observer: code collects facts and checks what code can decide; an LLM
// judge answers only atomic semantic questions, and alerts fail closed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { observe, judgeFindings } from "../lib/observe.mjs";

function repo() {
  const d = mkdtempSync(join(tmpdir(), "obs-"));
  const git = (...a) => execFileSync("git", a, { cwd: d, stdio: "pipe" }).toString().trim();
  git("init", "-q", "-b", "main"); git("config", "user.email", "t@t"); git("config", "user.name", "t");
  mkdirSync(join(d, ".asdlc")); writeFileSync(join(d, ".asdlc/state.json"), JSON.stringify({ version: 1, features: {} }));
  mkdirSync(join(d, "docs/handoffs/auth"), { recursive: true });
  const w = (f, o) => writeFileSync(join(d, "docs/handoffs/auth", f), JSON.stringify(o));
  w("epic.brief.json", { id: "epic", epic: "auth", outcome: "o", why: "w", write_scope: ["src/auth/**"], acceptance_evidence: "e" });
  w("B-1.brief.json", { id: "B-1", epic: "auth", outcome: "login works", why: "w", write_scope: ["src/auth/login/**"], acceptance_evidence: "t" });
  w("B-2.brief.json", { id: "B-2", epic: "auth", outcome: "o2", why: "w", write_scope: ["src/auth/**"], acceptance_evidence: "t" });
  writeFileSync(join(d, "a.txt"), "1"); git("add", "-A"); git("commit", "-qm", "init");
  return { d, w, git };
}
const ho = (o) => ({ status: "done", brief_id: "B-1", candidate: { sha: "x" }, paths: ["src/auth/login/a.ts"], verification: { level: "unit-test-verified", commands: ["npm test"], summary: "ok" }, residual_risk: "none", escalation: "none", ...o });

test("overlapping write scopes in one epic break single ownership", () => {
  const { d } = repo();
  const f = observe(d).findings;
  assert.ok(f.some((x) => x.rule === "single-owner" && /B-1/.test(x.detail) && /B-2/.test(x.detail)));
});

test("a handoff touching paths outside its brief is flagged", () => {
  const { d, w } = repo();
  w("B-1.handoff.json", ho({ paths: ["src/billing/x.ts"] }));
  assert.ok(observe(d).findings.some((x) => x.rule === "handoff-out-of-scope"));
});

test("a handoff without a brief is flagged", () => {
  const { d, w } = repo();
  w("B-9.handoff.json", ho({ brief_id: "B-9" }));
  assert.ok(observe(d).findings.some((x) => x.rule === "handoff-without-brief"));
});

test("an escalation nobody answered is flagged", () => {
  const { d, w } = repo();
  w("B-1.handoff.json", ho({ status: "blocked", escalation: "BLOCKED", verification: { level: "verifier-blocked", commands: [], summary: "env" } }));
  assert.ok(observe(d).findings.some((x) => x.rule === "unanswered-escalation"));
});

test("an accepted candidate that never reached the integration branch is flagged", () => {
  const { d, w, git } = repo();
  git("checkout", "-qb", "peer/b-1"); writeFileSync(join(d, "b.txt"), "2"); git("add", "-A"); git("commit", "-qm", "B-1: x");
  const sha = git("rev-parse", "HEAD"); git("checkout", "-q", "main");
  w("B-1.handoff.json", ho({ candidate: { sha }, decision: { decision: "accept", reason: "reran npm test: 3 passed" } }));
  assert.ok(observe(d).findings.some((x) => x.rule === "accepted-not-integrated"));
});

test("judge: only confident material gaps become alerts; unknown never does (fail closed)", async () => {
  const d = mkdtempSync(join(tmpdir(), "judge-"));
  const fake = join(d, "judge.sh");
  writeFileSync(fake, `#!/bin/sh\ncat > /dev/null\necho '{"answers":[{"id":"q1","answer":"material_gap","confidence":0.95,"why":"names a library, not an outcome"},{"id":"q2","answer":"material_gap","confidence":0.5,"why":"maybe"},{"id":"q3","answer":"unknown","confidence":0.99,"why":"?"}]}'\n`);
  chmodSync(fake, 0o755);
  const qs = [{ id: "q1", question: "a" }, { id: "q2", question: "b" }, { id: "q3", question: "c" }];
  const r = await judgeFindings(qs, { command: fake });
  assert.deepEqual(r.alerts.map((a) => a.id), ["q1"]);
  assert.deepEqual(r.uncertain.map((a) => a.id).sort(), ["q2", "q3"]);
});

test("judge: a broken judge produces no alerts and says so", async () => {
  const r = await judgeFindings([{ id: "q1", question: "a" }], { command: "/nonexistent/judge" });
  assert.equal(r.alerts.length, 0);
  assert.ok(r.error);
});
