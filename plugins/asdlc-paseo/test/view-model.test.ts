// What the sidebar shows for each agent and feature, so the human sees at a glance
// what is running, what waits on them, and what broke.
import { test } from "node:test";
import assert from "node:assert/strict";
import { agentState, gateAction, isWorking, phaseBadge, ROLE_ICON } from "../shared/view-model.ts";

const a = (over: Partial<Parameters<typeof agentState>[0]>) => ({ status: "idle" as const, requiresAttention: false, attentionReason: null, backgroundCount: 0, ...over });

test("an agent waiting on a permission is flagged for the human before anything else", () => {
  assert.deepEqual(agentState(a({ status: "running", requiresAttention: true, attentionReason: "permission" })), { tone: "warning", label: "needs approval", actionable: true });
});

test("running and error read differently, and only states the human must act on are actionable", () => {
  assert.equal(agentState(a({ status: "running" })).tone, "running");
  assert.equal(agentState(a({ status: "running" })).actionable, false);
  assert.equal(agentState(a({ status: "error" })).tone, "danger");
  assert.equal(agentState(a({ status: "error" })).actionable, true);
  assert.equal(agentState(a({ status: "idle" })).tone, "muted");
});

test("an idle agent with background work is working, not stalled", () => {
  assert.equal(agentState(a({ status: "idle", backgroundCount: 2 })).tone, "running");
});

test("running and done never share a tone", () => {
  assert.notEqual(phaseBadge("build").tone, phaseBadge("delivered").tone);
  assert.equal(phaseBadge("delivered").tone, "success");
});

test("only the two human gates become actions, phrased as what to do", () => {
  assert.equal(gateAction("spec"), "Approve spec");
  assert.equal(gateAction("uat-passed"), "Review demo");
  assert.equal(gateAction("build"), null);
});

test("every role has a Lucide icon in PascalCase, the form Paseo looks up", () => {
  for (const name of Object.values(ROLE_ICON)) assert.match(name, /^[A-Z][A-Za-z]+$/);
});

test("an agent with background work left is still working, even between turns", () => {
  assert.equal(isWorking({ status: "idle", backgroundCount: 1 }), true);
  assert.equal(isWorking({ status: "running", backgroundCount: 0 }), true);
  assert.equal(isWorking({ status: "idle", backgroundCount: 0 }), false);
});
