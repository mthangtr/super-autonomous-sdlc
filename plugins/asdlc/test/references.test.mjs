// The roles reach the forked pstack and repository-harness material only by name or
// relative path. A rename or deletion in the fork must fail here, not in a live run
// where the agent silently skips a step it cannot find.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROLE_FILES = [
  ...["supervisor", "lead", "peer", "protocol", "uat", "learn", "poteto-mode", "interrogate"].map((s) => `skills/${s}/SKILL.md`),
  "skills/poteto-mode/worker.md",
  ...readdirSync(join(ROOT, "agents")).map((f) => `agents/${f}`),
];
const exists = (name) => existsSync(join(ROOT, "skills", name, "SKILL.md")) || existsSync(join(ROOT, "agents", `${name}.md`));

test("every skill or agent a role names exists in the plugin", () => {
  const missing = [];
  for (const f of ROLE_FILES) {
    const text = readFileSync(join(ROOT, f), "utf8");
    const names = [
      ...[...text.matchAll(/asdlc:([a-z][a-z-]*)/g)].map((m) => m[1]),
      ...[...text.matchAll(/\.\.\/([a-z][a-z-]*)\/SKILL\.md/g)].map((m) => m[1]),
    ];
    for (const n of new Set(names)) if (!exists(n)) missing.push(`${f} → ${n}`);
  }
  assert.deepEqual(missing, []);
});

test("every playbook poteto-mode lists has a file", () => {
  const text = readFileSync(join(ROOT, "skills/poteto-mode/SKILL.md"), "utf8");
  const list = text.slice(text.lastIndexOf("## Playbooks")).split("\n").filter((l) => l.includes(", ")).pop();
  const kebab = (t) => t.trim().replace(/\.$/, "").toLowerCase().replace(/\s+/g, "-");
  const missing = list.split(",").map(kebab).filter((p) => !existsSync(join(ROOT, "skills/poteto-mode/playbooks", `${p}.md`)));
  assert.deepEqual(missing, []);
});

test("asdlc init's record templates are the docs the AGENTS block points at", () => {
  const block = readFileSync(join(ROOT, "templates/agents-block.md"), "utf8");
  for (const f of ["docs/README.md", "docs/WORKFLOW.md", "docs/templates/decision.md", "docs/templates/exec-plan.md"]) {
    assert.ok(block.includes(f), `block names ${f}`);
    assert.ok(existsSync(join(ROOT, "templates/record", f)), `${f} is installed by init`);
  }
});
