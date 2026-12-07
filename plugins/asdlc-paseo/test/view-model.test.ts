// What the sidebar shows for each agent and feature, so the human sees at a glance
// what is running, what waits on them, and what broke.
import { test } from "node:test";
import assert from "node:assert/strict";
import { agentState, isWorking, phaseBadge, projectStatus, ROLE_ICON } from "../shared/view-model.ts";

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

test("a project's status reads beside its name: the feature's phase, or with several the one that needs the human", () => {
  assert.equal(projectStatus([]), null);
  assert.deepEqual(projectStatus([{ name: "todo", phase: "uat-passed" }]), { tone: "warning", label: "demo ready" });
  assert.deepEqual(projectStatus([{ name: "a", phase: "build" }, { name: "b", phase: "spec" }, { name: "c", phase: "delivered" }]), { tone: "warning", label: "spec ready +2" });
  assert.deepEqual(projectStatus([{ name: "a", phase: "delivered" }, { name: "b", phase: "build" }]), { tone: "running", label: "building +1" });
});

test("every role has a Lucide icon in PascalCase, the form Paseo looks up", () => {
  for (const name of Object.values(ROLE_ICON)) assert.match(name, /^[A-Z][A-Za-z]+$/);
});

test("an agent with background work left is still working, even between turns", () => {
  assert.equal(isWorking({ status: "idle", backgroundCount: 1 }), true);
  assert.equal(isWorking({ status: "running", backgroundCount: 0 }), true);
  assert.equal(isWorking({ status: "idle", backgroundCount: 0 }), false);
});
