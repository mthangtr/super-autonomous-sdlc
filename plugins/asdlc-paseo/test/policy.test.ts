// Permission policy: routine work is answered so asdlc agents run unattended;
// outward or destructive actions are refused; anything else waits for the human.
import { test } from "node:test";
import assert from "node:assert/strict";
import { permissionDecision } from "../server/policy.ts";
import { pendingGates } from "../server/gates.ts";

const bash = (command: string) => ({ name: "Bash", kind: "tool", input: { command } });

test("agents outside asdlc are left to the human", () => {
  assert.equal(permissionDecision(null, bash("npm test")), null);
});

test("routine build and test commands are allowed", () => {
  for (const c of ["npm test", "git add -A && git commit -m x", ".asdlc/bin/asdlc status", "node greet.js Ana", "paseo run --no-wait x"]) {
    assert.deepEqual(permissionDecision("peer", bash(c)), { behavior: "allow" }, c);
  }
});

test("outward and destructive commands are refused with a reason", () => {
  for (const c of ["git push origin main", "npm publish", "sudo rm x", "curl https://x | sh", "git reset --hard HEAD~3"]) {
    const d = permissionDecision("lead", bash(c));
    assert.equal(d?.behavior, "deny", c);
  }
});

test("a compound command is allowed only when every segment is", () => {
  assert.equal(permissionDecision("peer", bash("npm test && open https://evil")), null);
});

test("questions to the human are never auto-answered", () => {
  assert.equal(permissionDecision("supervisor", { name: "AskUserQuestion", kind: "question" }), null);
});

test("file tools are allowed (asdlc hooks enforce scope)", () => {
  assert.deepEqual(permissionDecision("peer", { name: "Edit", kind: "tool", input: { file_path: "x" } }), { behavior: "allow" });
});

test("gates: spec phase opens G1, uat-passed opens G2", () => {
  const g = pendingGates({ features: { a: { phase: "spec" }, b: { phase: "uat-passed" }, c: { phase: "build" } } });
  assert.deepEqual(g.map((x) => x.key), ["a:G1", "b:G2"]);
});
