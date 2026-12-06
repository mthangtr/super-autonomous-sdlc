// Learning loop: code collects failure signals from the record since the last
// pass; lessons land in a capped, managed AGENTS.md block.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectSignals, addLesson, markLearned } from "../lib/learn.mjs";

function proj() {
  const d = mkdtempSync(join(tmpdir(), "learn-"));
  mkdirSync(join(d, ".asdlc/escalations"), { recursive: true });
  writeFileSync(join(d, ".asdlc/state.json"), "{}");
  mkdirSync(join(d, "docs/handoffs/auth"), { recursive: true });
  writeFileSync(join(d, "docs/handoffs/auth/B-1.handoff.json"), JSON.stringify({ brief_id: "B-1", status: "done", decision: { decision: "reject", reason: "test passed with a constant return; mutant survived" } }));
  writeFileSync(join(d, "docs/handoffs/auth/B-2.handoff.json"), JSON.stringify({ brief_id: "B-2", status: "failed", failure_class: "env", residual_risk: "port 3000 busy" }));
  writeFileSync(join(d, ".asdlc/escalations/1-peer.json"), JSON.stringify({ role: "peer", reason: "gate budget spent" }));
  mkdirSync(join(d, "docs/uat/login/abc"), { recursive: true });
  writeFileSync(join(d, "docs/uat/login/abc/manifest.json"), JSON.stringify({ records: { "AC-login-2": { verdict: "NOT VERIFIED", observed: "blank page", claim: "error shown" } } }));
  writeFileSync(join(d, "docs/uat/login/abc/acceptance.json"), JSON.stringify({ decision: "reject", note: "error text is unreadable on mobile" }));
  return d;
}

test("collects rejects, failures, escalations, failed UAT and G2 rejects", () => {
  const s = collectSignals(proj());
  const kinds = s.map((x) => x.kind).sort();
  assert.deepEqual(kinds, ["escalation", "g2-reject", "handoff-failed", "handoff-rejected", "uat-failed"]);
});

test("after a pass is marked, old signals are not collected again", () => {
  const d = proj();
  markLearned(d);
  assert.equal(collectSignals(d).length, 0);
});

test("lessons live in a managed AGENTS.md block, newest first, capped at 12 per section", () => {
  const d = proj();
  writeFileSync(join(d, "AGENTS.md"), "# Project\n\nhand-written notes\n");
  for (let i = 1; i <= 14; i++) addLesson(d, { section: "Testing", lesson: `lesson ${i}`, evidence: `B-${i}` });
  addLesson(d, { section: "Testing", lesson: "lesson 14", evidence: "dup" });
  const t = readFileSync(join(d, "AGENTS.md"), "utf8");
  assert.match(t, /hand-written notes/);
  const block = t.split("<!-- ASDLC:LESSONS:BEGIN -->")[1].split("<!-- ASDLC:LESSONS:END -->")[0];
  const bullets = block.match(/^- /gm);
  assert.equal(bullets.length, 12);
  assert.ok(block.indexOf("lesson 14") < block.indexOf("lesson 13"), "newest first");
  assert.ok(!block.includes("lesson 1 "), "oldest dropped");
  assert.equal(block.split("lesson 14").length - 1, 1, "duplicates collapse");
});
