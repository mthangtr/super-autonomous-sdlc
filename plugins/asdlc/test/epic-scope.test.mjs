// A Lead's authority ends at its epic. The Supervisor's epic brief carries the
// epic's write_scope; Peer briefs must sit inside it, and only the Supervisor
// writes the epic brief.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scopeWithin, checkBriefAuthority, scopeDecision, claimBrief, bashDecision } from "../lib/core.mjs";

function proj() {
  const d = mkdtempSync(join(tmpdir(), "epic-"));
  mkdirSync(join(d, ".asdlc"), { recursive: true });
  writeFileSync(join(d, ".asdlc/state.json"), "{}");
  mkdirSync(join(d, "docs/handoffs/auth"), { recursive: true });
  writeFileSync(join(d, "docs/handoffs/auth/epic.brief.json"), JSON.stringify({ id: "epic", epic: "auth", outcome: "o", why: "w", write_scope: ["src/auth/**", "test/auth/**"], acceptance_evidence: "e2e" }));
  return d;
}
const brief = (scope, id = "B-1") => ({ id, epic: "auth", outcome: "o", why: "w", write_scope: scope, acceptance_evidence: "t" });

test("scopeWithin: a narrower glob is inside a ** glob; a sibling is not", () => {
  assert.equal(scopeWithin(["src/auth/login/**"], ["src/auth/**"]), true);
  assert.equal(scopeWithin(["src/auth/a.ts"], ["src/auth/**"]), true);
  assert.equal(scopeWithin(["src/billing/pay.js"], ["src/auth/**"]), false);
  assert.equal(scopeWithin(["src/**"], ["src/auth/**"]), false, "wider is not inside");
});

test("a Lead cannot brief a Peer outside its epic's scope", () => {
  const d = proj();
  assert.throws(() => checkBriefAuthority(d, brief(["src/billing/pay.js"]), "lead"), /outside epic auth/);
  assert.doesNotThrow(() => checkBriefAuthority(d, brief(["src/auth/**"]), "lead"));
});

test("only the Supervisor writes the epic brief", () => {
  const d = proj();
  assert.throws(() => checkBriefAuthority(d, brief(["src/**"], "epic"), "lead"), /Supervisor/);
  assert.doesNotThrow(() => checkBriefAuthority(d, brief(["src/**"], "epic"), "supervisor"));
});

test("a Lead that claimed its epic writes plans and inside the epic only", () => {
  const d = proj();
  const lead = { agent_type: "asdlc:lead", agent_id: "L1" };
  claimBrief(d, { agentId: "L1", epic: "auth", brief: "epic" });
  assert.equal(scopeDecision({ projectDir: d, input: lead, filePath: join(d, "docs/plans/active/auth.md") }).allow, true);
  assert.equal(scopeDecision({ projectDir: d, input: lead, filePath: join(d, "src/auth/x.ts") }).allow, true);
  assert.equal(scopeDecision({ projectDir: d, input: lead, filePath: join(d, "src/billing/pay.js") }).allow, false);
});

test("brief write and claim are stamped for leads too", () => {
  const d = proj();
  const lead = { agent_type: "asdlc:lead", agent_id: "L1", tool_name: "Bash" };
  assert.match(bashDecision({ projectDir: d, input: { ...lead, tool_input: { command: ".asdlc/bin/asdlc brief claim auth epic" } } }).command, /ASDLC_ROLE=lead/);
  assert.match(bashDecision({ projectDir: d, input: { ...lead, tool_input: { command: ".asdlc/bin/asdlc brief write /tmp/b.json" } } }).command, /ASDLC_ROLE=lead/);
  const peer = { agent_type: "asdlc:peer", agent_id: "P1", tool_name: "Bash" };
  assert.equal(bashDecision({ projectDir: d, input: { ...peer, tool_input: { command: ".asdlc/bin/asdlc brief write /tmp/b.json" } } }).allow, false);
});
