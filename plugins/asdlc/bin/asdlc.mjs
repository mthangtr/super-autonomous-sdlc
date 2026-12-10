#!/usr/bin/env node
// asdlc CLI: the only writer of handoffs, UAT evidence, acceptance and phase state.
// Hooks call `asdlc hook <event>`; agents call the other commands through Bash.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import * as require_fs from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "../lib/core.mjs";
import * as video from "../lib/video.mjs";
import { observe, judgeFindings } from "../lib/observe.mjs";
import * as learn from "../lib/learn.mjs";
import { computeTriggers, isRecordPath } from "../lib/triggers.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const cwdDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const dir = core.recordRoot(cwdDir);
// The caller's worktree: its shell cwd when that belongs to this record (a Peer in
// a linked worktree), else the project dir.
const work = core.recordRoot(process.cwd()) === dir ? core.workRoot(process.cwd()) : core.workRoot(cwdDir);
const [cmd, sub, ...rest] = process.argv.slice(2);

function flags(args) {
  const o = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const v = args[i + 1] && !args[i + 1].startsWith("--") ? args[++i] : true;
      if (o[k] !== undefined) o[k] = [].concat(o[k], v); else o[k] = v;
    } else o._.push(a);
  }
  return o;
}
const out = (v) => process.stdout.write(typeof v === "string" ? v + "\n" : JSON.stringify(v, null, 2) + "\n");
const fail = (msg, code = 1) => { process.stderr.write(`asdlc: ${msg}\n`); process.exit(code); };
const readStdin = () => { try { return readFileSync(0, "utf8"); } catch { return ""; } };
const requireActive = () => { if (!core.isActive(dir)) fail(`no .asdlc/state.json in ${dir}; run \`asdlc init\` first`); };

const HELP = `asdlc <command>
  init                                   set up .asdlc/ and the docs layout in this repo
  status                                 phases, UAT progress, andon, escalations
  validate <brief|handoff> <file>        check a JSON file against its schema
  brief write <file>                     validate and store a brief (Lead/Supervisor)
  brief retry <epic> <id>                new brief id for a rejected brief (Lead)
  brief withdraw <epic> <id> --reason R  close a brief whose Peer never handed off (Lead)
  escalate <epic> --kind K --reason R    raise REOPEN_REQUEST|DEPENDENCY_REQUEST|BLOCKED (Lead/Peer)
  escalate answer <file> --reason R      answer an escalation (Supervisor)
  triggers [--role R] [--json]           skills whose trigger condition holds now
  onboard mark                           record that the repo was onboarded (Supervisor)
  brief claim <epic> <brief-id>          bind yourself to a brief; prints it (Peer, first action)
  handoff submit <file>                  validate and store a handoff (Peer)
  handoff wait <epic> [--timeout S]      block until every brief of the epic has a handoff (Lead)
  handoff decide <epic> <brief> accept|reject --reason <text>   (Lead)
  evidence record --feature F --ac AC-F-n --verdict V --claim C --observed O --driver D [--baseline B] [--treatment T] [--artifact path]...
  uat status <feature>                   per-AC verdicts at the current code SHA (exit 0 only when complete)
  phase set <feature> <phase>            move a feature; uat-passed and delivered are checked
  accept <feature> --decision accept|reject --note <the human's words>   record G2
  andon on <reason> | off | status       stop or resume all spawning
  video start <name> <url>               start a live 1920x1080 UAT recording (agent-browser)
  video act <name> <click|fill|type|select|check|hover|press> <selector> [text] --label "<instruction>"
                                         move the cursor to the element, then do the action
  video shot <name> [selector] --label "You now see ..."   mark a check, boxed around selector if given
  video start <name> --external          session fed by your own screenshots (mobile simulator, desktop app)
  video add <name> --image <png> [--box x,y,w,h] --label <text>   add an external screenshot step
  video stop <name>                      cut demo.mp4: each step's real footage, 1.5s between steps, red box + label
  observe [--judge] [--json]             protocol findings from the record (exit 4 on high findings)
  learn collect | mark                   failure signals since the last lesson pass / close the pass
  learn add --section S --lesson L --evidence E   add a lesson to AGENTS.md (12 per section)
  hook stop|pre-tool|session-start       hook entry points (read hook JSON on stdin)`;

const env = process.env;
const relativeTo = (p) => p.startsWith(dir + "/") ? p.slice(dir.length + 1) : p;

// Copy the CLI into the project so agents whose Bash sandbox cannot reach the
// plugin folder can still run it as .asdlc/bin/asdlc. Hooks forbid editing the copy.
function installRuntime(pdir) {
  const { cpSync, chmodSync, realpathSync } = require_fs;
  mkdirSync(join(pdir, ".asdlc"), { recursive: true });
  if (realpathSync(ROOT) === realpathSync(join(pdir, ".asdlc"))) return;
  for (const d of ["bin", "lib", "templates"]) cpSync(join(ROOT, d), join(pdir, ".asdlc", d), { recursive: true });
  for (const f of ["bin/asdlc", "bin/asdlc.mjs"]) chmodSync(join(pdir, ".asdlc", f), 0o755);
}
const role = () => core.resolveRole({}, env);

switch (cmd) {
  case "init": {
    const { execFileSync } = await import("node:child_process");
    const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
    let fresh = false;
    try { g("rev-parse", "--is-inside-work-tree"); } catch { g("init", "-q"); fresh = true; }
    mkdirSync(join(dir, ".asdlc/runtime"), { recursive: true });
    for (const d of ["docs/product", "docs/decisions", "docs/plans/active", "docs/plans/completed", "docs/handoffs", "docs/uat"])
      mkdirSync(join(dir, d), { recursive: true });
    if (!core.isActive(dir)) {
      // A repo with no code of its own yet has nothing to onboard, now or later.
      const own = g("ls-files").split("\n").filter((f) => f && !isRecordPath(f));
      core.writeState(dir, { version: 1, features: {}, ...(own.length ? {} : { onboarded: new Date().toISOString() }) });
    }
    // The record layout (map, workflow, templates); a file the project already has wins.
    const record = join(ROOT, "templates/record");
    const installed = [];
    for (const rel of require_fs.readdirSync(record, { recursive: true })) {
      const src = join(record, rel), dst = join(dir, rel);
      if (require_fs.statSync(src).isDirectory() || existsSync(dst)) continue;
      mkdirSync(dirname(dst), { recursive: true });
      require_fs.copyFileSync(src, dst);
      installed.push(rel);
    }
    const gi = join(dir, ".gitignore");
    const line = ".asdlc/runtime/";
    if (!existsSync(gi) || !readFileSync(gi, "utf8").includes(line)) writeFileSync(gi, (existsSync(gi) ? readFileSync(gi, "utf8") : "") + `\n${line}\n.asdlc/tmp/\n.asdlc/bin/\n.asdlc/lib/\n.asdlc/templates/\n.asdlc/observer/\n`);
    installRuntime(dir);
    const block = readFileSync(join(ROOT, "templates/agents-block.md"), "utf8");
    const agents = join(dir, "AGENTS.md");
    const cur = existsSync(agents) ? readFileSync(agents, "utf8") : "";
    const managed = cur.replace(/<!-- ASDLC:BEGIN -->[\s\S]*<!-- ASDLC:END -->\n?/, "");
    writeFileSync(agents, `${managed.trimEnd()}\n\n${block.trim()}\n`.trimStart());
    const claude = join(dir, "CLAUDE.md");
    if (!existsSync(claude)) writeFileSync(claude, "@AGENTS.md\n");
    g("add", ...(fresh ? ["-A"] : ["AGENTS.md", "CLAUDE.md", ".gitignore", ".asdlc/state.json", ...installed]));
    const commit = (...pre) => g(...pre, "commit", "-qm", "asdlc: init");
    try { if (g("diff", "--cached", "--name-only")) { try { commit(); } catch { commit("-c", "user.name=asdlc", "-c", "user.email=asdlc@localhost"); } } }
    catch (e) { fail(`initialised, but the init commit failed: ${e.message}`); }
    out(`asdlc initialised in ${dir}`);
    break;
  }
  case "status": {
    requireActive();
    const s = core.readState(dir);
    const features = Object.fromEntries(core.listFeatures(dir).map((f) => {
      const u = core.uatStatus(dir, f);
      return [f, { phase: s.features?.[f]?.phase ?? "grill", uat: `${u.acs.filter((a) => a.verdict === "VERIFIED").length}/${u.acs.length} VERIFIED`, sha: u.sha.slice(0, 7) }];
    }));
    out({ andon: core.andonRaised(dir) ? readFileSync(join(dir, ".asdlc/andon"), "utf8").trim() : false, features });
    break;
  }
  case "validate": {
    const errs = core.validate(sub, JSON.parse(readFileSync(rest[0], "utf8")));
    if (errs.length) fail(errs.join("\n"));
    out("valid");
    break;
  }
  case "brief": {
    requireActive();
    if (sub === "claim") {
      const [epic, id] = rest;
      if (!env.ASDLC_AGENT_ID) fail("brief claim needs your agent id; run it as plain `asdlc brief claim <epic> <id>` so the guard stamps it");
      try { out(core.claimBrief(dir, { agentId: env.ASDLC_AGENT_ID, epic, brief: id })); } catch (e) { fail(e.message); }
      break;
    }
    if (sub === "withdraw") {
      // A brief whose Peer died or was never spawned is closed by the Lead, with a reason
      // the record keeps; the outcome is re-scoped with a new brief.
      if (role() !== "lead") fail("only the Lead withdraws a brief");
      const f = flags(rest);
      const [epic, id] = f._;
      const bp = join(dir, "docs/handoffs", epic ?? "", `${id}.brief.json`);
      const hp = join(dir, "docs/handoffs", epic ?? "", `${id}.handoff.json`);
      if (!epic || !id || !existsSync(bp) || typeof f.reason !== "string") fail("usage: brief withdraw <epic> <brief-id> --reason <text>");
      if (existsSync(hp)) fail(`${id} already has a handoff; decide it instead`);
      const now = new Date().toISOString();
      writeFileSync(hp, JSON.stringify({ status: "blocked", brief_id: id, epic, candidate: { sha: core.headSha(work) }, paths: [], verification: { level: "verifier-blocked", commands: [], summary: "withdrawn by the Lead" }, residual_risk: f.reason, escalation: "BLOCKED", withdrawn: true, decision: { decision: "reject", reason: f.reason, at: now } }, null, 2) + "\n");
      core.commitRecord(dir, [hp], `asdlc: withdraw ${epic}/${id}`);
      out(`withdrew ${id}`);
      break;
    }
    if (sub === "retry") {
      // A retry is a new brief id, so the stop gate and handoff wait track it and the
      // rejected handoff (and its reason, which learn reads) stays as it was.
      if (role() !== "lead") fail("only the Lead retries a brief");
      const [epic, id] = rest;
      const src = join(dir, "docs/handoffs", epic ?? "", `${id}.brief.json`);
      if (!epic || !id || !existsSync(src)) fail("usage: brief retry <epic> <brief-id> (the brief must exist)");
      const srcBrief = JSON.parse(readFileSync(src, "utf8"));
      const hp = join(dir, "docs/handoffs", epic, `${id}.handoff.json`);
      if (existsSync(hp) && JSON.parse(readFileSync(hp, "utf8")).decision?.decision === "accept") fail(`${id} was accepted; there is nothing to retry`);
      const root = srcBrief.retry_of ?? id;
      let n = 2;
      while (existsSync(join(dir, "docs/handoffs", epic, `${root}r${n}.brief.json`))) n++;
      const nid = `${root}r${n}`;
      const p = join(dir, "docs/handoffs", epic, `${nid}.brief.json`);
      writeFileSync(p, JSON.stringify({ ...srcBrief, id: nid, retry_of: root, previous: id, base_sha: core.headSha(work) }, null, 2) + "\n");
      core.commitRecord(dir, [p], `asdlc: brief ${epic}/${nid} (retry of ${root})`);
      out(nid);
      break;
    }
    if (sub !== "write") fail(HELP);
    const b = JSON.parse(readFileSync(rest[0], "utf8"));
    const errs = core.validate("brief", b);
    if (errs.length) fail(errs.join("\n"));
    if (!b.epic) fail("the brief needs an `epic` field: it decides where the brief is filed and which epic scope bounds it");
    if (b.id === "epic" && !b.epic.startsWith("maint-") && !["spec-approved", "build"].includes(core.readState(dir).features?.[b.feature]?.phase)) fail(`epic ${b.epic}: feature ${b.feature} has no approved spec (G1) yet; a maintenance epic is named maint-*`);
    try { core.checkBriefAuthority(dir, b, role()); } catch (e) { fail(e.message); }
    const epic = b.epic;
    if (b.id !== "epic") b.base_sha ??= core.headSha(work);
    const p = join(dir, "docs/handoffs", epic, `${b.id}.brief.json`);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, JSON.stringify(b, null, 2) + "\n");
    core.commitRecord(dir, [p], `asdlc: brief ${epic}/${b.id}`);
    out(p);
    break;
  }
  case "handoff": {
    requireActive();
    if (sub === "wait") {
      const f = flags(rest);
      const epic = f._[0];
      if (!epic) fail("usage: handoff wait <epic> [--timeout <seconds>]");
      const until = Date.now() + Number(f.timeout ?? 100) * 1000;
      const missing = () => core.openBriefs(dir, epic).filter((b) => b.state === "no handoff yet");
      while (missing().length && Date.now() < until) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
      const left = missing();
      if (left.length) { out({ waiting_on: left.map((b) => b.id) }); process.exit(3); }
      out({ ready: core.openBriefs(dir, epic).map((b) => `${b.id}: ${b.state}`) });
      break;
    }
    if (sub === "submit") {
      const h = JSON.parse(readFileSync(rest[0], "utf8"));
      const errs = core.validate("handoff", h);
      if (errs.length) fail(errs.join("\n"));
      if (h.status === "done") { try { core.checkCandidate(work, h); } catch (e) { fail(e.message); } }
      const epic = h.epic;
      if (!epic) fail("the handoff needs an `epic` field: without it the stop gate cannot find your handoff");
      const p = join(dir, "docs/handoffs", epic, `${h.brief_id}.handoff.json`);
      if (existsSync(p) && JSON.parse(readFileSync(p, "utf8")).decision) fail(`${h.brief_id} is already decided; ask your Lead for \`asdlc brief retry ${epic} ${h.brief_id}\` and work under the new id`);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, JSON.stringify({ ...h, submitted_by: env.ASDLC_AGENT_ID ?? null, submitted_at: new Date().toISOString() }, null, 2) + "\n");
      core.commitRecord(dir, [p], `asdlc: handoff ${epic}/${h.brief_id} (${h.status})`);
      out(p);
    } else if (sub === "decide") {
      if (role() && role() !== "lead") fail("only the Lead accepts or rejects a handoff");
      const f = flags(rest);
      const [epic, brief, decision] = f._;
      if (!["accept", "reject"].includes(decision) || typeof f.reason !== "string") fail("usage: handoff decide <epic> <brief> accept|reject --reason <text>");
      const p = join(dir, "docs/handoffs", epic, `${brief}.handoff.json`);
      if (!existsSync(p)) fail(`no handoff at ${p}`);
      const h = JSON.parse(readFileSync(p, "utf8"));
      if (h.decision) fail(`${brief} is already decided (${h.decision.decision}); a new attempt is \`asdlc brief retry ${epic} ${brief}\``);
      h.decision = { decision, reason: f.reason, at: new Date().toISOString() };
      writeFileSync(p, JSON.stringify(h, null, 2) + "\n");
      core.commitRecord(dir, [p], `asdlc: ${decision} ${epic}/${brief}`);
      out(`${decision}ed ${brief}`);
    } else fail(HELP);
    break;
  }
  case "evidence": {
    requireActive();
    if (sub !== "record") fail(HELP);
    const f = flags(rest);
    try {
      const r = core.recordEvidence(dir, {
        role: role(), agentId: env.ASDLC_AGENT_ID, feature: f.feature, ac: f.ac, verdict: f.verdict,
        claim: f.claim, observed: f.observed, driver: f.driver, baseline: f.baseline, treatment: f.treatment,
        artifacts: f.artifact ? [].concat(f.artifact) : [],
      });
      core.commitRecord(dir, [dirname(r.manifestPath)], `asdlc: evidence ${f.feature} ${f.ac}`);
      out(r);
    } catch (e) { fail(e.message); }
    break;
  }
  case "uat": {
    requireActive();
    if (sub !== "status") fail(HELP);
    const u = core.uatStatus(dir, rest[0]);
    out(u);
    process.exit(u.complete ? 0 : 3);
  }
  case "phase": {
    requireActive();
    const [feature, phase] = rest;
    if (sub !== "set" || !core.PHASES.includes(phase)) fail(`usage: phase set <feature> <${core.PHASES.join("|")}>`);
    if (role() && role() !== "supervisor") fail("only the Supervisor sets a feature's phase");
    const NEXT = { undefined: ["grill"], grill: ["spec"], spec: ["grill", "spec-approved"], "spec-approved": ["spec", "build"], build: ["uat-passed"], "uat-passed": ["build", "delivered"], delivered: [] };
    const from = core.readState(dir).features?.[feature]?.phase;
    if (from !== phase && !NEXT[from].includes(phase)) fail(`${feature} is at ${from ?? "no phase"}; it can move to ${NEXT[from].join(" or ") || "nothing (delivered is final)"}, not ${phase}`);
    if (phase === "uat-passed" || phase === "delivered") {
      const u = core.uatStatus(dir, feature);
      if (!u.complete) fail(`UAT incomplete for ${feature}: ${u.problems.join("; ")}`);
    }
    if (phase === "delivered") {
      const ap = core.acceptancePath(dir, feature);
      if (!existsSync(ap)) fail(`no G2 acceptance for ${feature}: the human must accept the UAT demo first (asdlc accept)`);
      if (JSON.parse(readFileSync(ap, "utf8")).decision !== "accept") fail(`the human rejected ${feature} at G2 for this code; rebuild, rerun UAT and ask again`);
    }
    const s = core.readState(dir);
    s.features ??= {};
    const now = new Date().toISOString();
    s.features[feature] = { ...(s.features[feature] ?? {}), phase, updated_at: now, ...(phase === "spec-approved" ? { g1_sha: core.codeSha(dir), human_at: now, human_sha: core.headSha(dir) } : {}) };
    core.writeState(dir, s);
    core.commitRecord(dir, [".asdlc/state.json"], `asdlc: ${feature} → ${phase}`);
    out(`${feature} → ${phase}`);
    break;
  }
  case "accept": {
    requireActive();
    if (role() && role() !== "supervisor") fail("only the Supervisor records the human's G2 decision");
    const f = flags(rest);
    const feature = sub;
    if (!["accept", "reject"].includes(f.decision) || typeof f.note !== "string") fail("usage: accept <feature> --decision accept|reject --note <the human's words>");
    const u = core.uatStatus(dir, feature);
    if (f.decision === "accept" && !u.complete) fail(`cannot accept: UAT incomplete (${u.problems.join("; ")})`);
    const p = core.acceptancePath(dir, feature);
    if (existsSync(p)) fail(`the human already decided ${feature} at this commit (${JSON.parse(readFileSync(p, "utf8")).decision}); change the code and rerun UAT before asking again`);
    mkdirSync(dirname(p), { recursive: true });
    const now = new Date().toISOString();
    writeFileSync(p, JSON.stringify({ decision: f.decision, note: f.note, sha: u.sha, at: now }, null, 2) + "\n");
    // A rejected demo reopens the feature: left at uat-passed, the next product
    // commit would make every agent's stop gate report incomplete UAT.
    const s = core.readState(dir);
    s.features ??= {};
    s.features[feature] = { ...(s.features[feature] ?? {}), human_at: now, human_sha: core.headSha(dir), updated_at: now, ...(f.decision === "reject" ? { phase: "build" } : {}) };
    core.writeState(dir, s);
    core.commitRecord(dir, [p, ".asdlc/state.json"], `asdlc: G2 ${f.decision} ${feature}`);
    out(p);
    break;
  }
  case "escalate": {
    // Mid-run questions to the level above go through the record, so a Lead can
    // keep working (its stop gate holds it while briefs are open) and observe sees them.
    requireActive();
    const f = flags(rest);
    if (sub === "answer") {
      if (role() !== "supervisor") fail("only the Supervisor answers an escalation");
      const file = f._[0];
      const p = file && join(dir, file);
      if (!p || !/^\.asdlc\/escalations\/[^/]+\.json$/.test(file) || !existsSync(p) || typeof f.reason !== "string") fail("usage: escalate answer .asdlc/escalations/<file>.json --reason <text>");
      const e = JSON.parse(readFileSync(p, "utf8"));
      if (e.answer) fail(`${file} was already answered: ${e.answer.reason}`);
      e.answer = { reason: f.reason, at: new Date().toISOString() };
      writeFileSync(p, JSON.stringify(e, null, 2) + "\n");
      core.commitRecord(dir, [p], `asdlc: answer escalation ${file}`);
      out(file);
      break;
    }
    const epic = sub;
    if (!epic || !core.ESCALATIONS.includes(f.kind) || f.kind === "none" || typeof f.reason !== "string") fail(`usage: escalate <epic> --kind ${core.ESCALATIONS.filter((k) => k !== "none").join("|")} --reason <text>`);
    if (!["lead", "peer", "uat-verifier"].includes(role())) fail("Leads, Peers and the UAT verifier escalate; the Supervisor asks the human");
    const rel = `.asdlc/escalations/${epic}-${Date.now()}.json`;
    mkdirSync(join(dir, ".asdlc/escalations"), { recursive: true });
    writeFileSync(join(dir, rel), JSON.stringify({ epic, kind: f.kind, reason: f.reason, by: role(), agent: env.ASDLC_AGENT_ID ?? null, at: new Date().toISOString() }, null, 2) + "\n");
    core.commitRecord(dir, [join(dir, rel)], `asdlc: ${f.kind} on ${epic}`);
    out(rel);
    break;
  }
  case "triggers": {
    requireActive();
    const f = flags([sub, ...rest].filter((x) => x !== undefined));
    const t = computeTriggers(dir, { role: f.role });
    if (f.json) out(t); else for (const x of t) console.log(`run ${x.skill} (${x.role}): ${x.reason}`);
    break;
  }
  case "onboard": {
    requireActive();
    if (sub !== "mark") fail("usage: onboard mark");
    if (role() && role() !== "supervisor") fail("only the Supervisor marks the repo onboarded");
    const s = core.readState(dir);
    s.onboarded = new Date().toISOString();
    core.writeState(dir, s);
    core.commitRecord(dir, [".asdlc/state.json"], "asdlc: repository onboarded");
    out(`onboarded at ${s.onboarded}`);
    break;
  }
  case "andon": {
    requireActive();
    const p = join(dir, ".asdlc/andon");
    if (sub === "on") { writeFileSync(p, rest.join(" ") || "raised"); out("andon raised: spawning stops"); }
    else if (sub === "off") { if (existsSync(p)) (await import("node:fs")).unlinkSync(p); out("andon cleared"); }
    else out(core.andonRaised(dir) ? readFileSync(p, "utf8") : "clear");
    break;
  }
  case "video": {
    requireActive();
    const f = flags(rest);
    const name = f._[0];
    if (!name || !/^[\w-]+$/.test(name)) fail("usage: video <start|act|shot|add|stop> <name> ...");
    const vdir = join(dir, ".asdlc/tmp/video", name);
    const sessionPath = join(vdir, "session.json");
    const { execFileSync } = await import("node:child_process");
    const ab = (...a) => execFileSync("agent-browser", ["--session", `asdlc-${name}`, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const load = () => { if (!existsSync(sessionPath)) fail(`no video session ${name}; run video start first`); return JSON.parse(readFileSync(sessionPath, "utf8")); };
    const save = (s) => writeFileSync(sessionPath, JSON.stringify(s, null, 2));
    const label = (fallback) => (typeof f.label === "string" ? f.label : fallback);
    // Recording seconds; the footage after each step must exist before the next one, so the CLI waits it out.
    const now = (s) => (Date.now() - s.t0) / 1000;
    const pause = (s) => execFileSync("sleep", [String(s)]);
    const boxOf = (selector) => {
      try { ab("scrollintoview", selector); } catch {}
      try { return JSON.parse(ab("get", "box", selector, "--json")).data; } catch { return null; }
    };
    if (sub === "start" && f.external) {
      mkdirSync(vdir, { recursive: true });
      save({ name, external: true, steps: [] });
      out(`external video session ${name}: add screenshots with video add`);
    } else if (sub === "add") {
      const s = load();
      if (typeof f.image !== "string" || !existsSync(f.image)) fail("usage: video add <name> --image <png> [--box x,y,w,h] --label <text>");
      const n = String(s.steps.length).padStart(2, "0");
      const image = join(vdir, `${n}-shot.png`);
      (await import("node:fs")).copyFileSync(f.image, image);
      let box = null;
      if (typeof f.box === "string") {
        const [x, y, width, height] = f.box.split(",").map(Number);
        if ([x, y, width, height].some(Number.isNaN)) fail("--box is x,y,w,h in image pixels");
        box = { x, y, width, height };
      }
      s.steps.push({ label: label(`Step ${s.steps.length + 1}`), image, box });
      save(s);
      out(`added step ${n}${box ? " with red box" : ""}`);
    } else if (sub === "start") {
      const url = f._[1];
      if (!url) fail("usage: video start <name> <url>");
      mkdirSync(vdir, { recursive: true });
      ab("set", "viewport", String(video.VIDEO.width), String(video.VIDEO.height));
      const t0 = Date.now();
      ab("record", "start", join(vdir, "raw.mp4"), url, "--cursor");
      ab("mouse", "move", String(video.VIDEO.width / 2), String(video.VIDEO.height / 2));
      pause(video.PACE.gap);
      save({ name, url, t0, steps: [] });
      out(`recording ${name} at ${video.VIDEO.width}x${video.VIDEO.height}`);
    } else if (sub === "act") {
      const s = load();
      if (s.external) fail("video act needs a web session; use video add");
      const [, action, selector, ...text] = f._;
      if (!action || !selector) fail("usage: video act <name> <action> <selector> [text] --label <instruction>");
      const box = action === "press" ? null : boxOf(selector);
      const st = now(s);
      if (box) {
        const to = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
        try { ab("mouse", "move", String(to.x), String(to.y), "--duration", "500", "--human"); } catch {}
      }
      let ok = true, output = "";
      try { output = ab(action, ...(action === "press" ? [selector] : [selector, ...text])); } catch (e) { ok = false; output = String(e.stderr || e.message); }
      const done = now(s);
      pause(video.PACE.lead + video.PACE.tail);
      s.steps.push({ kind: "act", label: label(`${action} ${selector} ${text.join(" ")}`.trim()), action, selector, box, s: st, e: done, ok, output: output.slice(0, 500) });
      save(s);
      out(`${ok ? "ok" : "FAILED"}: ${action} ${selector}${box || action === "press" ? "" : " (no box found: label only for this step)"}`);
      if (!ok) process.exit(1);
    } else if (sub === "shot") {
      const s = load();
      const selector = f._[1];
      const box = selector ? boxOf(selector) : null;
      const st = now(s);
      pause(video.PACE.lead + video.PACE.check);
      s.steps.push({ kind: "shot", label: label("You now see the result"), selector: selector ?? null, box, s: st, e: st });
      save(s);
      out(`captured step ${s.steps.length}${selector && !box ? " (no box found: label only)" : ""}`);
    } else if (sub === "stop") {
      const s = load();
      if (!s.external) {
        try { ab("record", "stop"); } catch {}
        try { ab("close"); } catch {}
      }
      if (!s.steps.length) fail("no steps recorded");
      const { labels, note } = video.labelsFor(s.steps, vdir, `asdlc-${name}-label`);
      const demo = join(vdir, "demo.mp4"), raw = join(vdir, "raw.mp4");
      const r = s.external ? video.editStills({ steps: s.steps, output: demo, labels }) : video.editLive({ raw, steps: s.steps, output: demo, labels });
      out({ demo: relativeTo(demo), raw: s.external ? null : relativeTo(raw), seconds: r.total, ...(note ? { note } : {}), ...(r.windows ? { steps: r.windows.map((w, i) => `${i + 1}. ${w.from}s-${w.to}s ${s.steps[i].label}`) } : {}) });
    } else fail("usage: video <start|act|shot|add|stop> <name> ...");
    break;
  }
  case "observe": {
    requireActive();
    const f = flags([sub, ...rest].filter(Boolean));
    const r = observe(dir);
    const judged = f.judge ? await judgeFindings(r.questions) : null;
    const report = { at: new Date().toISOString(), findings: r.findings, judge: judged };
    mkdirSync(join(dir, ".asdlc/observer"), { recursive: true });
    writeFileSync(join(dir, ".asdlc/observer/latest.json"), JSON.stringify(report, null, 2));
    if (f.json) out(report);
    else {
      const lines = r.findings.map((x) => `[${x.severity}] ${x.rule} (${x.epic}): ${x.detail}`);
      for (const a of judged?.alerts ?? []) lines.push(`[judge] ${a.id}: ${a.why}`);
      if (judged?.error) lines.push(`[judge unavailable] ${judged.error}`);
      out(lines.length ? lines.join("\n") : "no findings");
    }
    process.exit(r.findings.some((x) => x.severity === "high") || judged?.alerts?.length ? 4 : 0);
  }
  case "learn": {
    requireActive();
    if (sub === "collect") out(learn.collectSignals(dir));
    else if (sub === "mark") { learn.markLearned(dir); core.commitRecord(dir, ["AGENTS.md", ".asdlc/learn.json"], "asdlc: lesson pass"); out("lesson pass closed"); }
    else if (sub === "add") {
      const f = flags(rest);
      if (typeof f.section !== "string" || typeof f.lesson !== "string") fail("usage: learn add --section S --lesson L --evidence E");
      out(learn.addLesson(dir, { section: f.section, lesson: f.lesson, evidence: typeof f.evidence === "string" ? f.evidence : undefined }));
    } else fail("usage: learn collect | mark | add ...");
    break;
  }
  case "hook": {
    let input = {};
    try { input = JSON.parse(readStdin() || "{}"); } catch {}
    // Prefer the agent's own cwd (it may be a linked worktree) when it belongs to this record.
    const pdir = input.cwd && core.recordRoot(input.cwd) === dir ? input.cwd : dir;
    if (sub === "stop") {
      const d = core.decideStop({ projectDir: pdir, input, env });
      if (d.block) out({ decision: "block", reason: d.reason });
      else if (d.escalated) out({ systemMessage: `asdlc: ${d.reason}` });
    } else if (sub === "pre-tool" && input.tool_name === "Bash") {
      const d = core.bashDecision({ projectDir: pdir, env, input });
      if (!d.allow) out({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: d.reason } });
      else if (d.command) out({ hookSpecificOutput: { hookEventName: "PreToolUse", updatedInput: { ...input.tool_input, command: d.command } } });
    } else if (sub === "pre-tool") {
      const filePath = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
      const d = core.scopeDecision({ projectDir: pdir, env, input, filePath });
      if (!d.allow) out({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: d.reason } });
    } else if (sub === "session-start") {
      if (!core.isActive(pdir)) break;
      installRuntime(pdir);
      const r = core.resolveRole(input, env);
      const s = core.readState(pdir);
      const lines = [
        `asdlc is active in this repo. Role: ${r ?? "not set (main session acts as Supervisor)"}.`,
        "Run the asdlc CLI as `.asdlc/bin/asdlc` (installed this session).",
        `Load the asdlc:${r === "lead" ? "lead" : r === "peer" ? "peer" : r === "reviewer" || r === "comment-sicko" ? "protocol" : r === "uat-verifier" ? "uat" : "supervisor"} skill before acting.`,
        `Feature phases: ${JSON.stringify(Object.fromEntries(Object.entries(s.features ?? {}).map(([k, v]) => [k, v.phase])))}`,
      ];
      if (core.andonRaised(pdir)) lines.push("ANDON is raised: do not spawn agents; report to the Supervisor.");
      if (!r || r === "supervisor") {
        const n = learn.collectSignals(pdir).length;
        if (n >= 3) lines.push(`${n} new failure signals since the last lesson pass: run the asdlc:learn skill before new work.`);
        for (const t of computeTriggers(pdir, { role: "supervisor" })) lines.push(`Trigger: run ${t.skill}: ${t.reason}.`);
      }
      out({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: lines.join("\n") } });
    }
    break;
  }
  default:
    out(HELP);
}
