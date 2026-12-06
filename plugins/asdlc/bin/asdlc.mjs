#!/usr/bin/env node
// asdlc CLI: the only writer of handoffs, UAT evidence, acceptance and phase state.
// Hooks call `asdlc hook <event>`; agents call the other commands through Bash.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import * as require_fs from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "../lib/core.mjs";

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
  brief claim <epic> <brief-id>          bind yourself to a brief; prints it (Peer, first action)
  handoff submit <file>                  validate and store a handoff (Peer)
  handoff decide <epic> <brief> accept|reject --reason <text>   (Lead)
  evidence record --feature F --ac AC-F-n --verdict V --claim C --observed O --driver D [--baseline B] [--treatment T] [--artifact path]...
  uat status <feature>                   per-AC verdicts at the current code SHA (exit 0 only when complete)
  phase set <feature> <phase>            move a feature; uat-passed and delivered are checked
  accept <feature> --decision accept|reject --note <the human's words>   record G2
  andon on <reason> | off | status       stop or resume all spawning
  hook stop|pre-tool|session-start       hook entry points (read hook JSON on stdin)`;

const env = process.env;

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
    if (!core.isActive(dir)) core.writeState(dir, { version: 1, features: {} });
    const gi = join(dir, ".gitignore");
    const line = ".asdlc/runtime/";
    if (!existsSync(gi) || !readFileSync(gi, "utf8").includes(line)) writeFileSync(gi, (existsSync(gi) ? readFileSync(gi, "utf8") : "") + `\n${line}\n.asdlc/tmp/\n.asdlc/bin/\n.asdlc/lib/\n.asdlc/templates/\n`);
    installRuntime(dir);
    const block = readFileSync(join(ROOT, "templates/agents-block.md"), "utf8");
    const agents = join(dir, "AGENTS.md");
    const cur = existsSync(agents) ? readFileSync(agents, "utf8") : "";
    const managed = cur.replace(/<!-- ASDLC:BEGIN -->[\s\S]*<!-- ASDLC:END -->\n?/, "");
    writeFileSync(agents, `${managed.trimEnd()}\n\n${block.trim()}\n`.trimStart());
    const claude = join(dir, "CLAUDE.md");
    if (!existsSync(claude)) writeFileSync(claude, "@AGENTS.md\n");
    g("add", ...(fresh ? ["-A"] : ["AGENTS.md", "CLAUDE.md", ".gitignore", ".asdlc/state.json"]));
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
    if (sub !== "write") fail(HELP);
    const b = JSON.parse(readFileSync(rest[0], "utf8"));
    const errs = core.validate("brief", b);
    if (errs.length) fail(errs.join("\n"));
    b.epic ??= env.ASDLC_EPIC ?? "_";
    try { core.checkBriefAuthority(dir, b, role()); } catch (e) { fail(e.message); }
    const epic = b.epic;
    const p = join(dir, "docs/handoffs", epic, `${b.id}.brief.json`);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, JSON.stringify(b, null, 2) + "\n");
    out(p);
    break;
  }
  case "handoff": {
    requireActive();
    if (sub === "submit") {
      const h = JSON.parse(readFileSync(rest[0], "utf8"));
      const errs = core.validate("handoff", h);
      if (errs.length) fail(errs.join("\n"));
      if (h.status === "done") { try { core.checkCandidate(work, h); } catch (e) { fail(e.message); } }
      const epic = h.epic || env.ASDLC_EPIC || "_";
      const p = join(dir, "docs/handoffs", epic, `${h.brief_id}.handoff.json`);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, JSON.stringify({ ...h, submitted_by: env.ASDLC_AGENT_ID ?? null, submitted_at: new Date().toISOString() }, null, 2) + "\n");
      out(p);
    } else if (sub === "decide") {
      if (role() && role() !== "lead") fail("only the Lead accepts or rejects a handoff");
      const f = flags(rest);
      const [epic, brief, decision] = f._;
      if (!["accept", "reject"].includes(decision) || typeof f.reason !== "string") fail("usage: handoff decide <epic> <brief> accept|reject --reason <text>");
      const p = join(dir, "docs/handoffs", epic, `${brief}.handoff.json`);
      if (!existsSync(p)) fail(`no handoff at ${p}`);
      const h = JSON.parse(readFileSync(p, "utf8"));
      h.decision = { decision, reason: f.reason, at: new Date().toISOString() };
      writeFileSync(p, JSON.stringify(h, null, 2) + "\n");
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
    if (phase === "uat-passed" || phase === "delivered") {
      const u = core.uatStatus(dir, feature);
      if (!u.complete) fail(`UAT incomplete for ${feature}: ${u.problems.join("; ")}`);
    }
    if (phase === "delivered" && !existsSync(core.acceptancePath(dir, feature))) fail(`no G2 acceptance for ${feature}: the human must accept the UAT demo first (asdlc accept)`);
    const s = core.readState(dir);
    s.features ??= {};
    s.features[feature] = { ...(s.features[feature] ?? {}), phase, updated_at: new Date().toISOString() };
    core.writeState(dir, s);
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
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, JSON.stringify({ decision: f.decision, note: f.note, sha: u.sha, at: new Date().toISOString() }, null, 2) + "\n");
    out(p);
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
        `asdlc is active in this repo. Role: ${r ?? "not set (main session acts as Supervisor)"}. Runtime: ${env.ASDLC_RUNTIME ?? "native"}.`,
        "Run the asdlc CLI as `.asdlc/bin/asdlc` (installed this session).",
        `Load the asdlc:${r === "lead" ? "lead" : r === "peer" || r === "reviewer" ? "peer" : r === "uat-verifier" ? "uat" : "supervisor"} skill before acting.`,
        `Feature phases: ${JSON.stringify(Object.fromEntries(Object.entries(s.features ?? {}).map(([k, v]) => [k, v.phase])))}`,
      ];
      if (core.andonRaised(pdir)) lines.push("ANDON is raised: do not spawn agents; report to the Supervisor.");
      out({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: lines.join("\n") } });
    }
    break;
  }
  default:
    out(HELP);
}
