// Native mode: a Peer binds itself to its brief with `asdlc brief claim`, so the
// scope and stop gates can find its brief by agent_id without per-agent env.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claimBrief, scopeDecision, decideStop, bashDecision } from "../lib/core.mjs";

function proj() {
  const d = mkdtempSync(join(tmpdir(), "claim-"));
  mkdirSync(join(d, ".asdlc"), { recursive: true });
  writeFileSync(join(d, ".asdlc/state.json"), JSON.stringify({ version: 1, features: {} }));
  mkdirSync(join(d, "docs/handoffs/auth"), { recursive: true });
  writeFileSync(join(d, "docs/handoffs/auth/B-2.brief.json"), JSON.stringify({ id: "B-2", outcome: "o", why: "w", write_scope: ["src/auth/**"], acceptance_evidence: "tests" }));
  return d;
}
const peer = { agent_type: "asdlc:peer", agent_id: "p7" };

test("claiming a brief that does not exist fails", () => {
  assert.throws(() => claimBrief(proj(), { agentId: "p7", epic: "auth", brief: "B-404" }), /no brief/);
});

test("a claimed brief scopes the native peer's writes", () => {
  const d = proj();
  claimBrief(d, { agentId: "p7", epic: "auth", brief: "B-2" });
  assert.equal(scopeDecision({ projectDir: d, input: peer, filePath: join(d, "src/auth/a.ts") }).allow, true);
  assert.equal(scopeDecision({ projectDir: d, input: peer, filePath: join(d, "src/billing/b.ts") }).allow, false);
});

test("a native peer that claimed a brief cannot stop without its handoff", () => {
  const d = proj();
  claimBrief(d, { agentId: "p7", epic: "auth", brief: "B-2" });
  const r = decideStop({ projectDir: d, input: { ...peer, hook_event_name: "SubagentStop", session_id: "s" } });
  assert.equal(r.block, true);
  assert.match(r.reason, /B-2/);
});

test("an unclaimed native peer may not write project files", () => {
  const d = proj();
  const r = scopeDecision({ projectDir: d, input: peer, filePath: join(d, "src/auth/a.ts") });
  assert.equal(r.allow, false);
  assert.match(r.reason, /brief claim/);
});

test("brief claim is stamped with the caller's agent id by the bash guard", () => {
  const d = proj();
  const r = bashDecision({ projectDir: d, input: { ...peer, tool_name: "Bash", tool_input: { command: "asdlc brief claim auth B-2" } } });
  assert.equal(r.allow, true);
  assert.match(r.command, /ASDLC_AGENT_ID=p7/);
});
