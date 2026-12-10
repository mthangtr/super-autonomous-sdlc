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

const RESTORED = ["statechart", "create-formal-verification-skill", "maintain-formal-verification-skill", "recall", "reflect", "reframe", "sharpen", "teach", "no-prose", "ketchup-video", "asdlc-help", "make-bot-ui", "automate-me", "onboard-repository", "audit-onboarding-proposal", "improve-workflow", "engineering-wisdom"];

test("the 17 restored skills are present", () => {
  assert.deepEqual(RESTORED.filter((n) => !existsSync(join(ROOT, "skills", n, "SKILL.md"))), []);
});

test("no upstream project name anywhere in the plugin", () => {
  const NAMES = /pstack|poteto|repository-harness|cursor-team-kit|cursor-skill|\.cursor\/|Lauren Tan|hoangnb24|HARNESS:BEGIN|\.harness-core|\bpaseo\b/i;
  const hits = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) { if (!["results", "node_modules", ".git", "test"].includes(e.name)) walk(p); }
    else if (/\.(md|mjs|js|ts|json|sh|py|ya?ml|tla|cfg|lean)$/.test(e.name) && NAMES.test(readFileSync(p, "utf8"))) hits.push(p.slice(ROOT.length + 1));
  } };
  walk(ROOT);
  assert.deepEqual(hits, []);
});

function triggerRows() {
  const text = readFileSync(join(ROOT, "skills/protocol/SKILL.md"), "utf8");
  const sec = text.slice(text.indexOf("## Triggers"), text.indexOf("\n## ", text.indexOf("## Triggers") + 3));
  return sec.split("\n").filter((l) => l.startsWith("| `")).map((l) => {
    const c = l.split("|").map((x) => x.trim());
    return { skill: c[1].replace(/`/g, ""), from: c[2], kind: c[5] };
  });
}

test("every restored skill (and ketchup) has a trigger row", () => {
  const have = new Set(triggerRows().map((r) => r.skill));
  assert.deepEqual([...RESTORED, "ketchup"].filter((n) => !have.has(n)), []);
});

test("every trigger row has a call site in the skill that runs it", () => {
  const missing = triggerRows().filter((r) => r.from !== "manual").filter((r) => !readFileSync(join(ROOT, "skills", r.from, "SKILL.md"), "utf8").includes(`Triggers: \`${r.skill}\``));
  assert.deepEqual(missing.map((r) => `${r.from} → ${r.skill}`), []);
});

test("code rows and lib/triggers.mjs agree", async () => {
  const { CODE_TRIGGERS } = await import("../lib/triggers.mjs");
  assert.deepEqual(triggerRows().filter((r) => r.kind === "code").map((r) => r.skill).sort(), [...CODE_TRIGGERS].sort());
});
