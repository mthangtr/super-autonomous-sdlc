// The roles reach the engine, its playbooks and the record templates only by name or
// relative path. A rename or deletion in the fork must fail here, not in a live run
// where the agent silently skips a step it cannot find.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROLE_FILES = [
  ...["supervisor", "lead", "peer", "protocol", "uat", "learn", "engine", "interrogate"].map((s) => `skills/${s}/SKILL.md`),
  "skills/engine/worker.md",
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

test("every playbook engine lists has a file", () => {
  const text = readFileSync(join(ROOT, "skills/engine/SKILL.md"), "utf8");
  const list = text.slice(text.lastIndexOf("## Playbooks")).split("\n").find((l) => l.startsWith("Investigation, "));
  const kebab = (t) => t.trim().replace(/\.$/, "").toLowerCase().replace(/\s+/g, "-");
  const missing = list.split(",").map(kebab).filter((p) => !existsSync(join(ROOT, "skills/engine/playbooks", `${p}.md`)));
  assert.deepEqual(missing, []);
});

test("asdlc init's record templates are the docs the AGENTS block points at", () => {
  const block = readFileSync(join(ROOT, "templates/agents-block.md"), "utf8");
  for (const f of ["docs/README.md", "docs/WORKFLOW.md", "docs/templates/decision.md", "docs/templates/exec-plan.md"]) {
    assert.ok(block.includes(f), `block names ${f}`);
    assert.ok(existsSync(join(ROOT, "templates/record", f)), `${f} is installed by init`);
  }
});

function* skillFiles(base = join(ROOT, "skills")) {
  for (const e of readdirSync(base, { withFileTypes: true })) {
    const p = join(base, e.name);
    if (e.isDirectory()) yield* skillFiles(p);
    else if (e.name.endsWith(".md")) yield p;
  }
}

test("no skill, agent or template names a removed step, tool or syntax", () => {
  const STALE = /Opening a PR|\*\*Babysit\*\*|\*\*Shipping\*\*|control skill|submit_handoff|explicitly invokes `\$|Use only when the user explicitly|\/deslop|generalPurpose|run_in_background/;
  const files = [...skillFiles(), ...readdirSync(join(ROOT, "agents")).map((f) => join(ROOT, "agents", f)), join(ROOT, "templates/agents-block.md")];
  const hits = files.flatMap((f) => readFileSync(f, "utf8").split("\n").map((l, i) => STALE.test(l) ? `${f.slice(ROOT.length + 1)}:${i + 1}` : null).filter(Boolean));
  assert.deepEqual(hits, []);
});

test("every skill description says when to use it", () => {
  const bad = readdirSync(join(ROOT, "skills")).filter((n) => existsSync(join(ROOT, "skills", n, "SKILL.md"))).filter((n) => {
    const fm = readFileSync(join(ROOT, "skills", n, "SKILL.md"), "utf8").split("---")[1] ?? "";
    const d = /description:\s*(?:>-?\s*)?["']?\s*(.*)/.exec(fm)?.[1] ?? "";
    return !(n.startsWith("principle-") ? /^Apply (when|to|before|after|during)\b/ : /^Use (when|for|to|before|after)\b/).test(d.trim());
  });
  assert.deepEqual(bad, []);
});
