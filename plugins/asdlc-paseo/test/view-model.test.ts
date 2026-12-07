// What the sidebar shows for each agent and feature, so the human sees at a glance
// what is running, what waits on them, and what broke.
import { test } from "node:test";
import assert from "node:assert/strict";
import { agentState, phaseBadge, ROLE_ICON } from "../shared/view-model.ts";

const a = (over: Partial<Parameters<typeof agentState>[0]>) => ({ status: "idle" as const, requiresAttention: false, attentionReason: null, ...over });

test("an agent waiting on a permission is flagged for the human before anything else", () => {
  assert.deepEqual(agentState(a({ status: "running", requiresAttention: true, attentionReason: "permission" })), { tone: "warning", label: "needs approval" });
});

test("running, error, finished and idle agents read differently", () => {
  assert.equal(agentState(a({ status: "running" })).tone, "info");
  assert.equal(agentState(a({ status: "error" })).tone, "danger");
  assert.equal(agentState(a({ requiresAttention: true, attentionReason: "finished" })).label, "finished");
  assert.equal(agentState(a({ status: "idle" })).tone, "muted");
});

test("the two human gates stand out; delivered reads as done", () => {
  assert.equal(phaseBadge("spec").tone, "warning");
  assert.match(phaseBadge("spec").label, /G1/);
  assert.equal(phaseBadge("uat-passed").tone, "warning");
  assert.match(phaseBadge("uat-passed").label, /G2/);
  assert.equal(phaseBadge("delivered").tone, "success");
  assert.equal(phaseBadge("build").tone, "info");
});

test("every role has a Lucide icon in PascalCase, the form Paseo looks up", () => {
  for (const name of Object.values(ROLE_ICON)) assert.match(name, /^[A-Z][A-Za-z]+$/);
});
