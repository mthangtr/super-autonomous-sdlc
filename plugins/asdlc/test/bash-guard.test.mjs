// Native-subagent mode has no per-agent env, so the CLI cannot see its caller.
// The PreToolUse Bash guard binds privileged CLI commands to the caller's agent_type.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bashDecision } from "../lib/core.mjs";

const proj = () => { const d = mkdtempSync(join(tmpdir(), "bg-")); mkdirSync(join(d, ".asdlc")); writeFileSync(join(d, ".asdlc/state.json"), "{}"); return d; };
const cmd = (c) => ({ tool_name: "Bash", tool_input: { command: c } });

test("only the uat-verifier subagent records evidence", () => {
  const d = proj();
  const c = "asdlc evidence record --feature f --ac AC-f-1 --verdict VERIFIED --claim x --observed y --driver web";
  assert.equal(bashDecision({ projectDir: d, env: {}, input: { ...cmd(c), agent_type: "asdlc:peer", agent_id: "a1" } }).allow, false);
  assert.equal(bashDecision({ projectDir: d, env: {}, input: { ...cmd(c), agent_id: undefined } }).allow, false, "main session is the Supervisor, not a verifier");
  const ok = bashDecision({ projectDir: d, env: {}, input: { ...cmd(c), agent_type: "asdlc:uat-verifier", agent_id: "v1" } });
  assert.equal(ok.allow, true);
  assert.match(ok.command, /ASDLC_ROLE=uat-verifier/, "the guard stamps the verified role onto the command");
});

test("a caller cannot forge its role with an env prefix", () => {
  const d = proj();
  const c = "ASDLC_ROLE=uat-verifier asdlc evidence record --feature f --ac AC-f-1 --verdict VERIFIED --claim x --observed y --driver web";
  assert.equal(bashDecision({ projectDir: d, env: {}, input: { ...cmd(c), agent_type: "asdlc:lead", agent_id: "l1" } }).allow, false);
});

test("G2 acceptance is recorded only from the main (Supervisor) session", () => {
  const d = proj();
  const c = "asdlc accept todo --decision accept --note ok";
  assert.equal(bashDecision({ projectDir: d, env: {}, input: { ...cmd(c), agent_type: "asdlc:lead", agent_id: "l1" } }).allow, false);
  assert.equal(bashDecision({ projectDir: d, env: {}, input: cmd(c) }).allow, true);
});

test("only a lead decides handoffs; raising andon is open to all", () => {
  const d = proj();
  assert.equal(bashDecision({ projectDir: d, env: {}, input: { ...cmd("asdlc handoff decide e B-1 accept --reason ok"), agent_type: "asdlc:peer", agent_id: "p" } }).allow, false);
  assert.equal(bashDecision({ projectDir: d, env: {}, input: { ...cmd("asdlc handoff decide e B-1 accept --reason ok"), agent_type: "asdlc:lead", agent_id: "l" } }).allow, true);
  assert.equal(bashDecision({ projectDir: d, env: {}, input: { ...cmd("asdlc andon on env broken"), agent_type: "asdlc:peer", agent_id: "p" } }).allow, true);
});

test("ordinary commands pass untouched", () => {
  const d = proj();
  const r = bashDecision({ projectDir: d, env: {}, input: { ...cmd("npm test"), agent_type: "asdlc:peer", agent_id: "p" } });
  assert.equal(r.allow, true);
  assert.equal(r.command, undefined);
});

test("shell writes into the record paths are refused", () => {
  const d = proj();
  for (const c of [
    "echo '{}' > docs/uat/f/abc/manifest.json",
    "cp /tmp/x.json docs/handoffs/e/B-1.handoff.json",
    "sed -i '' s/NOT/X/ docs/uat/f/abc/manifest.json",
    "cat x | tee .asdlc/state.json",
  ]) assert.equal(bashDecision({ projectDir: d, env: {}, input: { ...cmd(c), agent_type: "asdlc:peer", agent_id: "p" } }).allow, false, c);
  assert.equal(bashDecision({ projectDir: d, env: {}, input: { ...cmd("cat docs/uat/f/abc/manifest.json"), agent_type: "asdlc:peer", agent_id: "p" } }).allow, true, "reading is fine");
});

test("a privileged command run through a shell variable is still bound to the caller's role", () => {
  const d = proj();
  const c = "cd /x; A=.asdlc/bin/asdlc\n$A evidence record --feature f --ac AC-f-1 --verdict INCONCLUSIVE --claim c --observed o --driver web";
  const v = bashDecision({ projectDir: d, env: {}, input: { ...cmd(c), agent_type: "asdlc:uat-verifier", agent_id: "v1" } });
  assert.equal(v.allow, true);
  assert.match(v.command, /^export ASDLC_ROLE=uat-verifier/);
  assert.equal(bashDecision({ projectDir: d, env: {}, input: { ...cmd(c), agent_type: "asdlc:peer", agent_id: "p" } }).allow, false);
});
