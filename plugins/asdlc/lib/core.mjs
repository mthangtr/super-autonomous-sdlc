// asdlc core: the deterministic rules for done, briefs and handoffs, UAT evidence and scopes.
// Code owns facts (schemas, SHAs, checksums, budgets); no model judgement here.
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { join, relative, basename, isAbsolute, matchesGlob, dirname } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

export const ROLES = ["supervisor", "lead", "peer", "reviewer", "uat-verifier", "comment-sicko"];
export const LEVELS = [
  "type-check-only",
  "unit-test-verified",
  "e2e-verified",
  "live-uat-verified",
  "verifier-blocked",
  "verifier-failed",
];
export const ESCALATIONS = ["none", "REOPEN_REQUEST", "DEPENDENCY_REQUEST", "BLOCKED"];
export const FAILURE_CLASSES = ["cap-hit", "env", "network", "tool-error", "unknown"];
export const VERDICTS = ["VERIFIED", "NOT VERIFIED", "INCONCLUSIVE"];
export const PHASES = ["grill", "spec", "spec-approved", "build", "uat-passed", "delivered"];

// Paths only the asdlc CLI writes. Edit/Write tools are refused here so the
// record cannot be hand-edited into a pass.
const CLI_OWNED = ["docs/uat/**", "docs/handoffs/**", ".asdlc/state.json", ".asdlc/bin/**", ".asdlc/lib/**", ".asdlc/templates/**"];

// ---------- schemas ----------

const isStr = (v) => typeof v === "string" && v.trim().length > 0;
const isStrArr = (v) => Array.isArray(v) && v.every(isStr);

export function validate(kind, o) {
  const e = [];
  if (!o || typeof o !== "object") return [`${kind}: not an object`];
  const need = (k, ok, msg) => { if (!ok(o[k])) e.push(`${kind}.${k}: ${msg}`); };
  if (kind === "brief") {
    need("id", isStr, "required string");
    need("outcome", isStr, "required string");
    need("why", isStr, "required string");
    need("write_scope", (v) => isStrArr(v) && v.length > 0, "required non-empty list of globs");
    need("acceptance_evidence", isStr, "required: what proof the handoff must carry");
    if (o.mandatory_constraints !== undefined) need("mandatory_constraints", isStrArr, "list of strings");
    if (o.current_design !== undefined) need("current_design", isStr, "string (challengeable)");
    if (o.id === "epic") need("feature", isStr, "required on an epic brief: the feature (docs/product/<feature>) this epic builds");
  } else if (kind === "handoff") {
    need("status", (v) => ["done", "failed", "blocked"].includes(v), "done | failed | blocked");
    need("brief_id", isStr, "required string");
    need("candidate", (v) => v && isStr(v.sha), "required { branch?, sha }");
    need("paths", Array.isArray, "required list");
    need("verification", (v) => v && LEVELS.includes(v.level) && Array.isArray(v.commands) && isStr(v.summary),
      `required { level: ${LEVELS.join("|")}, commands[], summary }`);
    need("residual_risk", isStr, "required string");
    need("escalation", (v) => ESCALATIONS.includes(v), ESCALATIONS.join(" | "));
    if (o.status === "failed") need("failure_class", (v) => FAILURE_CLASSES.includes(v), FAILURE_CLASSES.join(" | "));
  } else if (kind === "evidence") {
    need("ac", isStr, "required acceptance id");
    need("verdict", (v) => VERDICTS.includes(v), VERDICTS.join(" | "));
    need("claim", isStr, "required");
    need("observed", isStr, "required");
    need("driver", isStr, "required (web|api|cli|mobile|desktop|...)");
  } else {
    e.push(`unknown kind ${kind}`);
  }
  return e;
}

// ---------- repo facts ----------

const git = (dir, ...a) => execFileSync("git", a, { cwd: dir, stdio: ["ignore", "pipe", "pipe"] }).toString().trim();

// The record (.asdlc, docs/handoffs, docs/uat) lives in the main worktree; a Peer
// in a linked worktree reads and writes it there.
export function recordRoot(dir) {
  try {
    const common = git(dir, "rev-parse", "--path-format=absolute", "--git-common-dir");
    return common.endsWith("/.git") ? realpathSync(dirname(common)) : dir;
  } catch {
    return dir;
  }
}
export function workRoot(dir) {
  try { return realpathSync(git(dir, "rev-parse", "--show-toplevel")); } catch { return realish(dir); }
}

// realpath of the nearest existing ancestor plus the rest, so paths to files not
// yet created compare correctly across /var vs /private/var style symlinks.
function realish(p) {
  let head = p, tail = [];
  while (!existsSync(head) && dirname(head) !== head) { tail.unshift(basename(head)); head = dirname(head); }
  try { return join(realpathSync(head), ...tail); } catch { return p; }
}

function nearestExisting(p) {
  let head = p;
  while (!existsSync(head) && dirname(head) !== head) head = dirname(head);
  return existsSync(head) && !statSync(head).isDirectory() ? dirname(head) : head;
}

export const isActive = (dir) => existsSync(join(recordRoot(dir), ".asdlc/state.json"));
export const andonRaised = (dir) => existsSync(join(recordRoot(dir), ".asdlc/andon"));

// Commit per task: the handoff's SHA must be a real commit and the brief's paths
// must have no uncommitted changes in the Peer's worktree.
export function checkCandidate(work, h) {
  try { git(work, "cat-file", "-e", `${h.candidate.sha}^{commit}`); }
  catch { throw new Error(`candidate SHA ${h.candidate.sha} is not a commit in this repo: commit your work, then submit the SHA`); }
  const dirty = h.paths?.length ? git(work, "status", "--porcelain", "--", ...h.paths) : "";
  if (dirty) throw new Error(`uncommitted changes in the handoff's paths:\n${dirty}\ncommit per task, then submit the new SHA`);
  // Scope holds however a file was written (Edit, Write or a shell command): every
  // product file changed by the Peer's commits must be in write_scope. Merges, the
  // Lead's and other epics' work are not the Peer's.
  const bp = join(recordRoot(work), "docs/handoffs", h.epic ?? "_", `${h.brief_id}.brief.json`);
  if (!existsSync(bp)) return;
  const brief = JSON.parse(readFileSync(bp, "utf8"));
  let log = "";
  try { log = git(work, "log", "--no-merges", "--format=%H%x09%s", ...(brief.base_sha ? [`${brief.base_sha}..${h.candidate.sha}`] : ["-n", "200", h.candidate.sha])); } catch { return; }
  // A Peer in its own worktree: every commit its branch has that the main checkout
  // lacks is its own, named or not. In a shared checkout, only the named ones.
  let unmerged = new Set();
  try { unmerged = new Set(git(work, "rev-list", "--no-merges", h.candidate.sha, "--not", git(recordRoot(work), "rev-parse", "HEAD")).split("\n").filter(Boolean)); } catch {}
  // Every product commit belongs to a brief ("<id>: …"); an unnamed one after the
  // brief was written can only be this Peer's, so it counts too. Record commits
  // ("asdlc: …") and commits another brief names are someone else's.
  const handoffs = join(recordRoot(work), "docs/handoffs");
  const briefIds = new Set(existsSync(handoffs) ? readdirSync(handoffs).flatMap((e) => { try { return readdirSync(join(handoffs, e)).filter((f) => f.endsWith(".brief.json")).map((f) => f.slice(0, -".brief.json".length)); } catch { return []; } }) : []);
  const owner = (subj) => /^([\w.-]+):/.exec(subj)?.[1];
  const mine = log.split("\n").filter(Boolean).map((l) => l.split("\t")).filter(([sha, subj]) => {
    if (unmerged.has(sha) || owner(subj) === h.brief_id) return true;
    if (/^asdlc:/.test(subj) || briefIds.has(owner(subj))) return false;
    return Boolean(brief.base_sha);
  });
  const record = ["docs/uat/", "docs/handoffs/", "docs/plans/", "docs/decisions/", ".asdlc/"];
  const outside = [...new Set(mine.flatMap(([sha]) => git(work, "diff-tree", "--no-commit-id", "--name-only", "-r", sha).split("\n").filter(Boolean)))]
    .filter((f) => !record.some((r) => f.startsWith(r)) && !brief.write_scope.some((g) => matchesGlob(f, g)));
  if (outside.length) throw new Error(`the candidate changes files outside brief ${h.brief_id}'s write_scope (${brief.write_scope.join(", ")}): ${outside.join(", ")}. Revert them, or raise a DEPENDENCY_REQUEST for that scope`);
}

// The SHA of the last commit that changed product code. Commits that only add
// evidence, handoffs, plans, decisions, agent instructions or asdlc state do not
// move it, so committing the record does not invalidate the evidence.
export const NOT_CODE = ["docs/uat", "docs/handoffs", "docs/plans", "docs/decisions", ".asdlc", "AGENTS.md", "CLAUDE.md"].map((p) => `:(exclude)${p}`);
export const headSha = (dir) => git(dir, "rev-parse", "HEAD");

export function codeSha(dir) {
  return git(dir, "log", "-1", "--format=%H", "--", ".", ...NOT_CODE);
}

function trackedDirty(dir) {
  return git(dir, "status", "--porcelain", "--untracked-files=no", "--", ".", ...NOT_CODE);
}

// The CLI commits each record file it writes, and only those paths, so the record
// lives in git without sweeping in an agent's unfinished work. A commit git
// refuses (mid-merge, a failing hook) is reported, never fatal.
export function commitRecord(dir, paths, message) {
  dir = recordRoot(dir);
  const rels = paths.map((p) => relative(dir, isAbsolute(p) ? p : join(dir, p)));
  try {
    git(dir, "add", "--", ...rels);
    if (!git(dir, "diff", "--cached", "--name-only", "--", ...rels)) return true;
    git(dir, "commit", "-q", "-m", message, "--", ...rels);
    return true;
  } catch (e) {
    process.stderr.write(`asdlc: wrote ${rels.join(", ")} but could not commit it (${String(e.message).split("\n")[0]}); commit it yourself\n`);
    return false;
  }
}

export function readState(dir) {
  return JSON.parse(readFileSync(join(dir, ".asdlc/state.json"), "utf8"));
}
export function writeState(dir, s) {
  writeFileSync(join(dir, ".asdlc/state.json"), JSON.stringify(s, null, 2) + "\n");
}

export function specAcceptanceIds(dir, feature) {
  dir = recordRoot(dir);
  const p = join(dir, "docs/product", feature, "spec.md");
  if (!existsSync(p)) return [];
  const re = new RegExp(`\\bAC-${feature.replace(/[^\w-]/g, "")}-\\d+\\b`, "g");
  return [...new Set(readFileSync(p, "utf8").match(re) ?? [])];
}

const sha256 = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

// ---------- UAT evidence ----------

export function recordEvidence(dir, r) {
  dir = recordRoot(dir);
  if (r.role !== "uat-verifier") throw new Error("only the uat-verifier role records UAT evidence");
  const errs = validate("evidence", r);
  if (errs.length) throw new Error(errs.join("; "));
  const acs = specAcceptanceIds(dir, r.feature);
  if (!acs.includes(r.ac)) throw new Error(`${r.ac} is not an acceptance id in docs/product/${r.feature}/spec.md (known: ${acs.join(", ") || "none"})`);
  if (trackedDirty(dir)) throw new Error("uncommitted product changes: commit the candidate before UAT so evidence binds to a SHA");
  const sha = codeSha(dir);
  const base = join(dir, "docs/uat", r.feature, sha);
  mkdirSync(join(base, "artifacts"), { recursive: true });
  const mPath = join(base, "manifest.json");
  const m = existsSync(mPath) ? JSON.parse(readFileSync(mPath, "utf8")) : { feature: r.feature, sha, records: {} };
  const artifacts = (r.artifacts ?? []).map((a) => {
    const src = isAbsolute(a) ? a : join(dir, a);
    if (!existsSync(src)) throw new Error(`artifact not found: ${a}`);
    const dest = join(base, "artifacts", `${r.ac}-${basename(src)}`);
    copyFileSync(src, dest);
    return { path: relative(dir, dest), sha256: sha256(dest) };
  });
  m.records[r.ac] = {
    verdict: r.verdict,
    claim: r.claim,
    baseline: r.baseline ?? null,
    treatment: r.treatment ?? null,
    observed: r.observed,
    driver: r.driver,
    artifacts,
    verifier_agent_id: r.agentId ?? null,
    timestamp: new Date().toISOString(),
  };
  writeFileSync(mPath, JSON.stringify(m, null, 2) + "\n");
  return { manifestPath: mPath, sha };
}

export function uatStatus(dir, feature) {
  dir = recordRoot(dir);
  const acs = specAcceptanceIds(dir, feature);
  const sha = codeSha(dir);
  const manifestPath = join(dir, "docs/uat", feature, sha, "manifest.json");
  const m = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { records: {} };
  const problems = [];
  if (acs.length === 0) problems.push(`docs/product/${feature}/spec.md has no AC-${feature}-<n> ids`);
  const rows = acs.map((id) => {
    const rec = m.records[id];
    if (!rec) { problems.push(`${id}: no evidence at ${sha.slice(0, 7)}`); return { id, verdict: null }; }
    if (rec.verdict !== "VERIFIED") problems.push(`${id}: ${rec.verdict}`);
    for (const a of rec.artifacts ?? []) {
      const p = join(dir, a.path);
      if (!existsSync(p) || sha256(p) !== a.sha256) problems.push(`${id}: artifact ${a.path} missing or checksum mismatch`);
    }
    return { id, verdict: rec.verdict };
  });
  return { feature, sha, manifestPath, acs: rows, problems, complete: problems.length === 0 };
}

export function acceptancePath(dir, feature) {
  dir = recordRoot(dir);
  return join(dir, "docs/uat", feature, codeSha(dir), "acceptance.json");
}

// ---------- roles ----------

// A subagent is the role it was spawned as. ASDLC_ROLE is what the Bash guard
// stamps on an asdlc CLI call; a subagent never borrows it from its parent.
export function resolveRole(input = {}, env = {}) {
  const m = /^asdlc:([\w-]+)$/.exec(input.agent_type ?? "");
  const spawnedAs = m && ROLES.includes(m[1]) ? m[1] : null;
  if (input.agent_id && spawnedAs) return spawnedAs;
  if (ROLES.includes(env.ASDLC_ROLE)) return env.ASDLC_ROLE;
  return spawnedAs;
}

// ---------- epic authority ----------

// True when every glob in `inner` lies inside some glob of `outer`.
export function scopeWithin(inner, outer) {
  return inner.every((g) => outer.some((o) => {
    if (g === o) return true;
    if (!o.endsWith("/**")) return false;
    const prefix = o.slice(0, -2);
    return g.startsWith(prefix) && !(g.endsWith("/**") && g.length < o.length);
  }));
}

export function checkBriefAuthority(dir, b, role) {
  dir = recordRoot(dir);
  const epic = b.epic ?? "_";
  if (b.id === "epic") {
    if (role !== "supervisor") throw new Error("only the Supervisor writes an epic brief");
    return;
  }
  const ep = join(dir, "docs/handoffs", epic, "epic.brief.json");
  if (!existsSync(ep)) throw new Error(`epic ${epic} has no epic brief: the Supervisor writes it first, and every Peer brief lives inside one`);
  const epicScope = JSON.parse(readFileSync(ep, "utf8")).write_scope ?? [];
  if (!scopeWithin(b.write_scope, epicScope)) {
    throw new Error(`write_scope ${b.write_scope.join(", ")} is outside epic ${epic} (${epicScope.join(", ")}). Work outside the epic goes back to the Supervisor as a DEPENDENCY_REQUEST.`);
  }
}

// ---------- brief claims (native mode) ----------

const claimPath = (dir, agentId) => join(dir, ".asdlc/runtime/claims", `${String(agentId).replace(/[^\w-]/g, "_")}.json`);

export function claimBrief(dir, { agentId, epic, brief }) {
  dir = recordRoot(dir);
  const b = join(dir, "docs/handoffs", epic, `${brief}.brief.json`);
  if (!existsSync(b)) throw new Error(`no brief ${brief} in docs/handoffs/${epic}; the Lead writes it with \`asdlc brief write\``);
  mkdirSync(join(dir, ".asdlc/runtime/claims"), { recursive: true });
  writeFileSync(claimPath(dir, agentId), JSON.stringify({ epic, brief }));
  return JSON.parse(readFileSync(b, "utf8"));
}

// Brief context for the caller: the brief its agent id claimed.
function briefContext(dir, input, env) {
  const id = input.agent_id ?? env.ASDLC_AGENT_ID;
  if (id && existsSync(claimPath(dir, id))) {
    const c = JSON.parse(readFileSync(claimPath(dir, id), "utf8"));
    const b = join(dir, "docs/handoffs", c.epic, `${c.brief}.brief.json`);
    const scope = existsSync(b) ? JSON.parse(readFileSync(b, "utf8")).write_scope : undefined;
    return { ...c, scope };
  }
  return null;
}

// ---------- stop gate ----------

function handoffPath(dir, epic, brief) {
  return join(dir, "docs/handoffs", epic, `${brief}.handoff.json`);
}

// Briefs of an epic that still lack a handoff, or whose handoff the Lead has not decided.
export function openBriefs(dir, epic) {
  dir = recordRoot(dir);
  const base = join(dir, "docs/handoffs", epic);
  if (!existsSync(base)) return [];
  return readdirSync(base)
    .filter((f) => f.endsWith(".brief.json") && f !== "epic.brief.json")
    .map((f) => f.slice(0, -".brief.json".length))
    .flatMap((id) => {
      const p = handoffPath(dir, epic, id);
      if (!existsSync(p)) return [{ id, state: "no handoff yet" }];
      return JSON.parse(readFileSync(p, "utf8")).decision ? [] : [{ id, state: "handoff not decided" }];
    });
}

export function openEscalations(dir, epic) {
  const d = join(recordRoot(dir), ".asdlc/escalations");
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => ({ file: `.asdlc/escalations/${f}`, ...JSON.parse(readFileSync(join(d, f), "utf8")) })).filter((e) => e.epic === epic && !e.answer);
}

function stopProblems(dir, role, env, input) {
  const problems = [];
  if (role === "lead") {
    const epic = briefContext(dir, input, env)?.epic;
    let open = epic ? openBriefs(dir, epic) : [];
    // Waiting on the Supervisor's answer is a legitimate stop once no Peer is still
    // working: the Supervisor answers, then resumes this Lead or starts a fresh one.
    if (epic && openEscalations(dir, epic).some((e) => e.by === "lead")) open = open.filter((b) => b.state === "no handoff yet");
    const waiting = epic && openEscalations(dir, epic).some((e) => e.by === "lead");
    const briefed = epic && existsSync(join(recordRoot(dir), "docs/handoffs", epic)) && readdirSync(join(recordRoot(dir), "docs/handoffs", epic)).some((f) => f.endsWith(".brief.json") && f !== "epic.brief.json");
    if (epic && !briefed && !waiting) problems.push(`epic ${epic} has no Peer brief: the work is done by Peers. Write a brief (\`.asdlc/bin/asdlc brief write <file>\`) and spawn a Peer, or \`asdlc escalate ${epic}\` if it cannot be briefed`);
    if (open.length) problems.push(`epic ${epic} has open briefs (${open.map((b) => `${b.id}: ${b.state}`).join(", ")}): your Peers may still be running. Run \`.asdlc/bin/asdlc handoff wait ${epic}\`, then decide each handoff, before you report`);
  }
  // Reviewers and the UAT verifier only read and record; product files they changed
  // (through Bash, which the write hook cannot see) must be reverted before they stop.
  if (["reviewer", "uat-verifier", "comment-sicko"].includes(role)) {
    let changed = [];
    try { changed = git(dir, "status", "--porcelain", "--untracked-files=all", "--", ".", ...NOT_CODE).split("\n").filter(Boolean).map((l) => l.replace(/^[ MADRCU?!]{1,2} /, "")); } catch {}
    if (changed.length) problems.push(`you changed product files, which your role may not do: ${changed.join(", ")}. Revert them (git checkout -- <file>, or delete new files); keep experiments under .asdlc/tmp/`);
  }
  const ctx = ["peer", "uat-verifier"].includes(role) ? briefContext(dir, input, env) : null;
  if (ctx?.brief) {
    const p = handoffPath(dir, ctx.epic, ctx.brief);
    if (!existsSync(p)) {
      problems.push(`no handoff for brief ${ctx.brief}: run \`asdlc handoff submit <file>\` with status, candidate SHA, verification and escalation`);
    } else {
      const errs = validate("handoff", JSON.parse(readFileSync(p, "utf8")));
      if (errs.length) problems.push(`handoff ${relative(dir, p)} is invalid: ${errs.join("; ")}`);
    }
  }
  // Feature phases are the Supervisor's: a Lead or Peer of another epic must not be
  // held because a feature waiting at G2 went stale when their own work landed.
  if (role !== "supervisor") return problems;
  const state = readState(dir);
  for (const [f, s] of Object.entries(state.features ?? {})) {
    // delivered is terminal: `phase set delivered` already proved UAT and G2 at that
    // SHA, and later product commits belong to other work.
    if (s.phase === "uat-passed") {
      const u = uatStatus(dir, f);
      if (!u.complete) problems.push(`feature ${f} is marked ${s.phase} but UAT is incomplete: ${u.problems.join("; ")}`);
    }
  }
  return problems;
}

export function decideStop({ projectDir, input = {}, env = {} }) {
  const dir = recordRoot(projectDir);
  if (!isActive(dir)) return { block: false };
  const role = callerRole(input, env);
  const problems = stopProblems(dir, role, env, input);
  const runtime = join(dir, ".asdlc/runtime");
  mkdirSync(runtime, { recursive: true });
  const key = `${input.session_id ?? "nosession"}-${input.agent_id ?? "main"}`.replace(/[^\w-]/g, "_");
  const counterPath = join(runtime, `gate-${key}.json`);
  if (problems.length === 0) {
    writeFileSync(counterPath, JSON.stringify({ blocks: 0 }));
    return { block: false };
  }
  const budget = Number(env.ASDLC_GATE_BUDGET ?? 5);
  const prev = existsSync(counterPath) ? JSON.parse(readFileSync(counterPath, "utf8")).blocks : 0;
  if (prev >= budget) {
    writeFileSync(counterPath, JSON.stringify({ blocks: 0 }));
    const reason = `gate budget (${budget}) spent; escalating: ${problems.join(" | ")}`;
    escalate(dir, role, briefContext(dir, input, env), reason);
    return { block: false, escalated: true, reason };
  }
  writeFileSync(counterPath, JSON.stringify({ blocks: prev + 1 }));
  return {
    block: true,
    reason: `asdlc gate (${prev + 1}/${budget}): ${problems.join(" | ")}. Fix these. If you cannot: a Peer submits a handoff with escalation BLOCKED; a Lead runs \`asdlc escalate <epic> --kind BLOCKED --reason …\`.`,
  };
}

function escalate(dir, role, ctx, reason) {
  if (ctx?.brief && ["peer", "uat-verifier"].includes(role)) {
    const p = handoffPath(dir, ctx.epic, ctx.brief);
    if (!existsSync(p)) {
      mkdirSync(join(p, ".."), { recursive: true });
      writeFileSync(p, JSON.stringify({
        status: "blocked",
        brief_id: ctx.brief,
        candidate: { sha: codeSha(dir) },
        paths: [],
        verification: { level: "verifier-blocked", commands: [], summary: "written by the asdlc gate after the loop budget ran out" },
        residual_risk: reason,
        escalation: "BLOCKED",
      }, null, 2) + "\n");
    }
  }
  const escDir = join(dir, ".asdlc/escalations");
  mkdirSync(escDir, { recursive: true });
  const ep = join(escDir, `${ctx?.epic ?? "none"}-${Date.now()}.json`);
  writeFileSync(ep, JSON.stringify({ epic: ctx?.epic ?? null, kind: "BLOCKED", by: role ?? "unknown", brief: ctx?.brief ?? null, reason, at: new Date().toISOString() }, null, 2) + "\n");
  const written = [ep];
  if (ctx?.brief && ["peer", "uat-verifier"].includes(role) && existsSync(handoffPath(dir, ctx.epic, ctx.brief))) written.push(handoffPath(dir, ctx.epic, ctx.brief));
  commitRecord(dir, written, `asdlc: gate escalation (${role ?? "unknown"}${ctx?.brief ? ` ${ctx.brief}` : ""})`);
}

// ---------- write scope ----------

const ROLE_SCOPES = {
  supervisor: ["docs/product/**", "docs/decisions/**", ".asdlc/tmp/**"],
  "uat-verifier": [".asdlc/tmp/**"],
  reviewer: [".asdlc/tmp/**"],
  "comment-sicko": [],
};

export function scopeDecision({ projectDir, env = {}, input = {}, filePath }) {
  const dir = recordRoot(projectDir);
  if (!isActive(dir) || !filePath) return { allow: true };
  const abs = isAbsolute(filePath) ? filePath : join(input.cwd ?? workRoot(projectDir), filePath);
  // Judge the path inside the worktree that holds the file: a Peer in a linked
  // worktree writes there while CLAUDE_PROJECT_DIR still names the main checkout.
  const fileWork = workRoot(nearestExisting(abs));
  const work = recordRoot(fileWork) === dir ? fileWork : workRoot(projectDir);
  const rel = relative(work, realish(abs));
  if (rel.startsWith("..")) return { allow: true };
  const role = callerRole(input, env);
  if (CLI_OWNED.some((g) => matchesGlob(rel, g))) {
    return { allow: false, reason: `${rel} is written only by the asdlc CLI (handoff submit, evidence record, phase set) so the record stays trustworthy` };
  }
  // Fail closed: a caller whose scope is not bound writes nothing outside scratch.
  let scope = role ? ROLE_SCOPES[role] : [".asdlc/tmp/**"];
  if (role === "peer" || role === "lead") {
    const ctx = briefContext(dir, input, env);
    // A Lead plans and judges; Peers write the product. The epic's scope bounds the
    // Lead's briefs, not its own writes, so every product change arrives as a handoff.
    if (ctx?.scope) scope = role === "lead" ? [".asdlc/tmp/**", "docs/plans/**", "docs/decisions/**"] : [...ctx.scope, ".asdlc/tmp/**"];
    else return { allow: false, reason: `claim your brief first: \`.asdlc/bin/asdlc brief claim <epic> <${role === "lead" ? "epic" : "brief-id"}>\` binds your write_scope` };
  }
  if (scope.some((g) => matchesGlob(rel, g))) return { allow: true };
  return { allow: false, reason: `${role} may write only ${scope.join(", ")}; ${rel} is outside. Ask the owner of that scope (via your Lead) instead.` };
}

// ---------- privileged CLI commands (Bash guard) ----------

const PRIVILEGED = [
  { re: /\bevidence\s+record\b/, roles: ["uat-verifier"] },
  { re: /\bhandoff\s+decide\b/, roles: ["lead"] },
  { re: /(asdlc\S*|\$\{?\w+\}?)\s+accept\s/, roles: ["supervisor"] },
  { re: /\bphase\s+set\b/, roles: ["supervisor"] },
  { re: /\bbrief\s+claim\b/, roles: ["peer", "reviewer", "uat-verifier", "lead"] },
  { re: /\bbrief\s+write\b/, roles: ["supervisor", "lead"] },
  { re: /\bbrief\s+retry\b/, roles: ["lead"] },
  { re: /\bbrief\s+withdraw\b/, roles: ["lead"] },
  { re: /\bhandoff\s+submit\b/, roles: ["peer", "uat-verifier"] },
  { re: /\bescalate\s+answer\b/, roles: ["supervisor"] },
  { re: /\bonboard\s+mark\b/, roles: ["supervisor"] },
  { re: /\bescalate\s+(?!answer\b)\S/, roles: ["lead", "peer", "uat-verifier"] },
];

// The caller's role: the subagent type it was spawned as, else ASDLC_ROLE, else
// the main session, which is the Supervisor.
export function callerRole(input = {}, env = {}) {
  return resolveRole(input, env) ?? (input.agent_id ? null : "supervisor");
}

export function bashDecision({ projectDir, env = {}, input = {} }) {
  const dir = recordRoot(projectDir);
  const c = input.tool_input?.command ?? "";
  if (!isActive(dir)) return { allow: true };
  const RECORD = String.raw`(docs/uat/|docs/handoffs/|\.asdlc/(state\.json|bin/|lib/|templates/))`;
  const writesRecord = new RegExp(String.raw`(>>?|\btee\b|\bcp\b|\bmv\b|\brm\b|\bsed\s+-i|\btruncate\b|\bdd\b)[^|;&\n]*${RECORD}`).test(c);
  if (writesRecord && !/^\s*asdlc\b/.test(c)) {
    return { allow: false, reason: "docs/uat, docs/handoffs and .asdlc/state.json are written only through the asdlc CLI" };
  }
  if (!/\basdlc(\.mjs)?\b/.test(c)) return { allow: true };
  // Any mention of asdlc plus a privileged subcommand counts, so calling the CLI
  // through a variable or a wrapper cannot skip the role binding.
  const rule = PRIVILEGED.find((p) => p.re.test(c));
  if (!rule) return { allow: true };
  if (/\bASDLC_(ROLE|AGENT_ID)\s*=/.test(c)) return { allow: false, reason: "set no ASDLC_ROLE/ASDLC_AGENT_ID yourself; the asdlc guard stamps your real role" };
  const role = callerRole(input, env);
  if (!rule.roles.includes(role)) {
    return { allow: false, reason: `this asdlc command is reserved for ${rule.roles.join(" or ")}; you are ${role ?? "an unknown agent"}. Hand it to the right role through your Lead or Supervisor.` };
  }
  const id = env.ASDLC_AGENT_ID ?? input.agent_id ?? "main";
  return { allow: true, command: `export ASDLC_ROLE=${role} ASDLC_AGENT_ID=${String(id).replace(/[^\w-]/g, "")}; ${c}` };
}

export function listFeatures(dir) {
  const p = join(dir, "docs/product");
  return existsSync(p) ? readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
}
