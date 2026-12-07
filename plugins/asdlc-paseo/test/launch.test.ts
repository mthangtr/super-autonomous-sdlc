// The human chooses when a chat is the asdlc Supervisor: by picking the
// "asdlc Supervisor" profile, whose system prompt carries the plugin's marker.
// A plain chat, even in an asdlc repo, stays an ordinary agent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { launchRole } from "../server/launch.ts";
import { SUPERVISOR_MARKER, SUPERVISOR_PROFILE, withSupervisorProfile } from "../shared/profile.ts";

test("a chat started from the asdlc Supervisor profile is the Supervisor", () => {
  assert.equal(launchRole({}, SUPERVISOR_PROFILE.systemPrompt), "supervisor");
});

test("a plain chat is not forced into a role", () => {
  assert.equal(launchRole({}, undefined), null);
  assert.equal(launchRole({}, "You are a helpful assistant."), null);
});

test("an explicit role from paseo run wins", () => {
  assert.equal(launchRole({ ASDLC_ROLE: "peer" }, SUPERVISOR_PROFILE.systemPrompt), "peer");
});

test("adding the profile is idempotent and keeps the human's own profiles", () => {
  const mine = { id: "mine", name: "Mine", provider: "claude" };
  const once = withSupervisorProfile([mine]);
  assert.deepEqual(once.map((p) => p.id), ["mine", SUPERVISOR_PROFILE.id]);
  assert.equal(withSupervisorProfile(once), null, "already present: nothing to patch");
  assert.ok(SUPERVISOR_PROFILE.systemPrompt.includes(SUPERVISOR_MARKER));
});

test("the RPC name is one Paseo accepts (it refuses to load the plugin otherwise)", async () => {
  const { addSupervisorProfile } = await import("../shared/rpc.ts");
  assert.match(addSupervisorProfile.name, /^[a-z][a-z0-9._-]*$/);
});

test("asdlc agents default to Auto mode; a mode the human picked is kept", async () => {
  const { launchMode } = await import("../server/launch.ts");
  assert.equal(launchMode("lead", undefined), "auto");
  assert.equal(launchMode("peer", "default"), "auto");
  assert.equal(launchMode("supervisor", "plan"), "plan");
  assert.equal(launchMode(null, undefined), undefined, "ordinary chats are left alone");
});

test("an agent's role comes from metadata, else from the asdlc.role label paseo run sets", async () => {
  const { roleOf } = await import("../shared/roles.ts");
  assert.equal(roleOf({ metadata: {}, labels: { "asdlc.role": "peer" } }), "peer");
  assert.equal(roleOf({ metadata: { "asdlc.role": "lead" }, labels: {} }), "lead");
  assert.equal(roleOf({ metadata: {}, labels: {} }), null);
});
