// After a Lead's turn, high observer findings go to that Lead's Supervisor.
import { test } from "node:test";
import assert from "node:assert/strict";
import { observerAlert } from "../server/observer.ts";

test("no high findings, no message", () => {
  assert.equal(observerAlert({ findings: [{ rule: "pending-decision", severity: "info", epic: "a", detail: "x" }] }), null);
});

test("high findings and judge alerts become one message for the Supervisor", () => {
  const m = observerAlert({
    findings: [{ rule: "single-owner", severity: "high", epic: "auth", detail: "B-1 and B-2 share src/auth/**" }],
    judge: { alerts: [{ id: "auth/B-1/outcome", why: "names a library" }], uncertain: [] },
  });
  assert.match(m!, /single-owner/);
  assert.match(m!, /names a library/);
  assert.match(m!, /asdlc observer/);
});
