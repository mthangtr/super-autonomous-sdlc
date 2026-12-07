// A new chat opened in an asdlc repo is its Supervisor, the same rule as a native
// main session, so the human starts one from Paseo's composer (any profile) with no CLI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchRole } from "../server/launch.ts";

function repo(asdlc: boolean) {
  const d = mkdtempSync(join(tmpdir(), "launch-"));
  if (asdlc) { mkdirSync(join(d, ".asdlc")); writeFileSync(join(d, ".asdlc/state.json"), "{}"); }
  return d;
}

test("a chat opened in an asdlc repo with no role is the Supervisor", () => {
  assert.equal(launchRole({}, repo(true)), "supervisor");
});

test("an explicit role from paseo run wins", () => {
  assert.equal(launchRole({ ASDLC_ROLE: "peer" }, repo(true)), "peer");
});

test("a chat outside an asdlc repo gets no role", () => {
  assert.equal(launchRole({}, repo(false)), null);
  assert.equal(launchRole({}, undefined), null);
});
