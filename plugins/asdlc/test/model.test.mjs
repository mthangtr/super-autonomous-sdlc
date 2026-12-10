// The pipeline model is checked exhaustively, and the real CLI behaves like it:
// random walks over the model's enabled actions are replayed through the CLI and
// the stop gates, and after every step the record must agree with the model.
// A failing walk prints its seed; rerun with ASDLC_MODEL_SEED=<seed>.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { check } from "../verify/pipeline/check.mjs";
import { initial, actions, blocked, CURRENT } from "../verify/pipeline/model.mjs";
import { decideStop } from "../lib/core.mjs";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../bin/asdlc.mjs");

test("the model satisfies every property, and each earlier rule breaks the one it should", () => {
  assert.deepEqual(check().violations, []);
  const broken = (rules) => check({ ...CURRENT, ...rules }).violations.map((v) => v.property);
  assert.ok(broken({ rejectReopens: false, gateAllRoles: true }).includes("NoForeignWedge"));
  assert.ok(broken({ deliverNeedsAccept: false }).includes("DeliveredOnlyIfAccepted"));
  assert.ok(broken({ decisionsFinal: false }).includes("DecisionsFinal"));
  assert.ok(broken({ leadWaitsOnEscalation: false }).includes("CanAlwaysFinish"));
});

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function world() {
  const d = mkdtempSync(join(tmpdir(), "model-"));
  const git = (...a) => execFileSync("git", a, { cwd: d, stdio: "pipe" }).toString().trim();
  git("init", "-q"); git("config", "user.email", "t@t"); git("config", "user.name", "t");
  const run = (args, role = "") => spawnSync("node", [CLI, ...args], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d, ASDLC_ROLE: role, ASDLC_AGENT_ID: role ? `${role}-1` : "" }, encoding: "utf8" });
  const ok = (args, role) => { const r = run(args, role); assert.equal(r.status, 0, `${args.join(" ")}: ${r.stderr}`); return r.stdout.trim(); };
  const file = (rel, text) => { mkdirSync(dirname(join(d, rel)), { recursive: true }); writeFileSync(join(d, rel), text); };
  const commit = (rel, msg) => { file(rel, String(Math.random())); git("add", rel); git("commit", "-qm", msg); return git("rev-parse", "HEAD"); };
  ok(["init"]);
  const brief = (id, slot) => { const p = join(d, `.asdlc/tmp/${id}.json`); file(`.asdlc/tmp/${id}.json`, JSON.stringify({ id, epic: "e1", outcome: "o", why: "w", write_scope: [`src/${slot}/**`], acceptance_evidence: "t" })); return p; };
  // Another epic's Lead, to check it is never held by f1.
  file("docs/handoffs/e2/epic.brief.json", JSON.stringify({ id: "epic", epic: "e2", feature: "f2", outcome: "o", why: "w", write_scope: ["src/f2/**"], acceptance_evidence: "t" }));
  // Every product commit belongs to a brief: f2's Peer works under F2-1.
  file("docs/handoffs/e2/F2-1.brief.json", JSON.stringify({ id: "F2-1", epic: "e2", outcome: "o", why: "w", write_scope: ["src/**"], acceptance_evidence: "t" }));
  file("docs/handoffs/e2/F2-1.handoff.json", JSON.stringify({ status: "done", brief_id: "F2-1", epic: "e2", decision: { decision: "accept", reason: "r" } }));
  git("add", "-A"); git("commit", "-qm", "asdlc: e2");
  ok(["phase", "set", "f1", "grill"], "supervisor");
  return { d, git, run, ok, file, commit, brief, ids: { b1: "b1", b2: "b2" }, rescopes: 0 };
}

function apply(w, name) {
  const [act, arg] = name.split(":");
  const id = arg && w.ids[arg];
  switch (act) {
    case "spec": w.file("docs/product/f1/spec.md", "- AC-f1-1: Given x, When y, Then z.\n"); w.git("add", "-A"); w.git("commit", "-qm", "asdlc: spec"); return w.ok(["phase", "set", "f1", "spec"], "supervisor");
    case "approveG1": return w.ok(["phase", "set", "f1", "spec-approved"], "supervisor");
    case "startBuild": {
      const p = join(w.d, ".asdlc/tmp/epic.json");
      w.file(".asdlc/tmp/epic.json", JSON.stringify({ id: "epic", epic: "e1", feature: "f1", outcome: "o", why: "w", write_scope: ["src/**"], acceptance_evidence: "t" }));
      w.ok(["brief", "write", p], "supervisor");
      return w.ok(["phase", "set", "f1", "build"], "supervisor");
    }
    case "write": return w.ok(["brief", "write", w.brief(id, arg)], "lead");
    case "submit": {
      const sha = w.commit(`src/${arg}/x.js`, `${id}: work`);
      const h = join(w.d, `.asdlc/tmp/${id}.h.json`);
      w.file(`.asdlc/tmp/${id}.h.json`, JSON.stringify({ status: "done", brief_id: id, epic: "e1", candidate: { sha }, paths: [], verification: { level: "unit-test-verified", commands: ["t"], summary: "ok" }, escalation: "none", residual_risk: "none" }));
      return w.ok(["handoff", "submit", h], "peer");
    }
    case "accept": w.ok(["handoff", "decide", "e1", id, "accept", "--reason", "reran"], "lead"); return w.commit("src/merged.txt", `${id}: merged by the Lead`);
    case "reject": return w.ok(["handoff", "decide", "e1", id, "reject", "--reason", "weak"], "lead");
    case "retry": w.ids[arg] = w.ok(["brief", "retry", "e1", id], "lead"); return;
    case "rescope": { const nid = `${arg}s${++w.rescopes}`; w.ids[arg] = nid; return w.ok(["brief", "write", w.brief(nid, arg)], "lead"); }
    case "escalate": w.escFile = w.ok(["escalate", "e1", "--kind", "BLOCKED", "--reason", "need a call"], "lead"); return;
    case "answer": return w.ok(["escalate", "answer", w.escFile, "--reason", "go"], "supervisor");
    case "evidence": return w.ok(["evidence", "record", "--feature", "f1", "--ac", "AC-f1-1", "--verdict", "VERIFIED", "--claim", "z", "--observed", "z", "--driver", "cli"], "uat-verifier");
    case "uatPassed": return w.ok(["phase", "set", "f1", "uat-passed"], "supervisor");
    case "humanAccept": return w.ok(["accept", "f1", "--decision", "accept", "--note", "yes"], "supervisor");
    case "humanReject": return w.ok(["accept", "f1", "--decision", "reject", "--note", "no"], "supervisor");
    case "deliver": return arg === "f1" ? w.ok(["phase", "set", "f1", "delivered"], "supervisor") : undefined; // f2 lives in the model only
    case "fixAfterReject": return w.commit("src/fix.js", "F2-1: fix after G2");
    case "backToBuild": return w.ok(["phase", "set", "f1", "build"], "supervisor");
    case "otherWork": return w.commit("src/f2/y.js", "F2-1: f2 work");
    default: throw new Error(`no CLI mapping for ${name}`);
  }
}

function agree(w, s, step, seed) {
  let n = 0;
  const stop = (input) => decideStop({ projectDir: w.d, input: { session_id: `s${seed}-${step}-${n++}`, ...input } }).block;
  const where = `seed ${seed}, step ${step}`;
  assert.equal(stop({}), blocked(s, "supervisor"), `${where}: Supervisor stop gate`);
  if (s.phase.f1 === "build" || s.phase.f1 === "uatPassed") {
    w.run(["brief", "claim", "e1", "epic"], "lead");
    assert.equal(stop({ agent_type: "asdlc:lead", agent_id: "lead-1" }), blocked(s, "lead:f1"), `${where}: Lead f1 stop gate`);
  }
  w.run(["brief", "claim", "e2", "epic"], "lead");
  assert.equal(stop({ agent_type: "asdlc:lead", agent_id: "lead-2" }), false, `${where}: another epic's Lead is never held`);
  // When the model forbids delivering, the CLI must refuse it (a refused call changes nothing).
  if (s.phase.f1 !== "delivered" && !actions(s).some((a) => a.name === "deliver:f1")) assert.notEqual(w.run(["phase", "set", "f1", "delivered"], "supervisor").status, 0, `${where}: deliver refused while the model forbids it; model state ${JSON.stringify(s)}`);
}

test("random walks through the real CLI agree with the model", { timeout: 600_000 }, () => {
  const walks = Number(process.env.ASDLC_MODEL_WALKS ?? 3);
  for (let i = 0; i < walks; i++) {
    const seed = Number(process.env.ASDLC_MODEL_SEED ?? 1000 + i);
    const rnd = mulberry32(seed);
    const w = world();
    let s = initial();
    for (let step = 0; step < 40; step++) {
      const next = actions(s);
      if (!next.length) break;
      const a = next[Math.floor(rnd() * next.length)];
      apply(w, a.name);
      s = a.next;
      agree(w, s, step, seed);
      if (s.phase.f1 === "delivered") break;
    }
    if (process.env.ASDLC_MODEL_SEED) break;
  }
});
