// Protocol observer. Code owns the facts and every rule code can
// decide; an LLM judge answers only atomic semantic questions, and its answers
// become alerts only when confident (fail closed).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, matchesGlob } from "node:path";
import { spawnSync, execFileSync } from "node:child_process";
import { recordRoot, scopeWithin } from "./core.mjs";

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

function epics(dir) {
  const root = join(dir, "docs/handoffs");
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => {
    const files = readdirSync(join(root, e.name));
    const briefs = {}, handoffs = {};
    for (const f of files) {
      const m = /^(.+)\.(brief|handoff)\.json$/.exec(f);
      if (!m) continue;
      try { (m[2] === "brief" ? briefs : handoffs)[m[1]] = { ...readJson(join(root, e.name, f)), _path: `docs/handoffs/${e.name}/${f}` }; } catch {}
    }
    return { epic: e.name, briefs, handoffs };
  });
}

const overlap = (a, b) => scopeWithin(a, b) || scopeWithin(b, a);

function isAncestor(dir, sha) {
  try { execFileSync("git", ["cat-file", "-e", `${sha}^{commit}`], { cwd: dir, stdio: "ignore" }); } catch { return null; }
  try { execFileSync("git", ["merge-base", "--is-ancestor", sha, "HEAD"], { cwd: dir, stdio: "ignore" }); return true; } catch { return false; }
}

export function observe(projectDir) {
  const dir = recordRoot(projectDir);
  const findings = [], questions = [];
  const add = (rule, severity, epic, detail) => findings.push({ rule, severity, epic, detail });
  for (const { epic, briefs, handoffs } of epics(dir)) {
    const peerBriefs = Object.entries(briefs).filter(([id]) => id !== "epic");
    const accepted = (id) => handoffs[id]?.decision?.decision === "accept";
    for (let i = 0; i < peerBriefs.length; i++) for (let j = i + 1; j < peerBriefs.length; j++) {
      const [a, ba] = peerBriefs[i], [b, bb] = peerBriefs[j];
      if (!accepted(a) && !accepted(b) && overlap(ba.write_scope ?? [], bb.write_scope ?? [])) {
        add("single-owner", "high", epic, `open briefs ${a} and ${b} share write scope (${ba.write_scope} / ${bb.write_scope})`);
      }
    }
    for (const [id, b] of peerBriefs) {
      questions.push({ id: `${epic}/${id}/outcome`, question: `Is this brief's "outcome" phrased as an observable outcome rather than a pre-chosen implementation (a named library, function or file to write)? Outcome: ${JSON.stringify(b.outcome)}` });
    }
    for (const [id, h] of Object.entries(handoffs)) {
      const brief = briefs[id] ?? briefs[h.brief_id];
      if (!brief) { add("handoff-without-brief", "high", epic, `${h._path} has no brief ${id}`); continue; }
      const outside = (h.paths ?? []).filter((p) => !(brief.write_scope ?? []).some((g) => matchesGlob(p, g)));
      if (outside.length) add("handoff-out-of-scope", "high", epic, `${id} touched ${outside.join(", ")} outside ${brief.write_scope}`);
      if (h.escalation && h.escalation !== "none" && !h.decision) add("unanswered-escalation", "high", epic, `${id} escalated ${h.escalation} with no Lead decision`);
      else if (h.status === "done" && !h.decision) add("pending-decision", "info", epic, `${id} handoff awaits ACCEPT/REJECT`);
      if (h.decision?.decision === "accept") {
        if (isAncestor(dir, h.candidate?.sha) === false) add("accepted-not-integrated", "medium", epic, `${id} accepted at ${String(h.candidate.sha).slice(0, 7)} but not merged into HEAD`);
        questions.push({ id: `${epic}/${id}/accept-evidence`, question: `Does this ACCEPT reason cite a verification command the Lead reran and what it observed, rather than restating the Peer's claim? Reason: ${JSON.stringify(h.decision.reason)}` });
      }
    }
  }
  const escDir = join(dir, ".asdlc/escalations");
  if (existsSync(escDir)) for (const f of readdirSync(escDir).filter((n) => n.endsWith(".json"))) {
    const e = JSON.parse(readFileSync(join(escDir, f), "utf8"));
    if (!e.answer) add("unanswered-escalation", "high", e.epic ?? null, `${e.kind ?? "BLOCKED"} from ${e.by ?? e.role ?? "?"}: ${e.reason} (.asdlc/escalations/${f}; answer with asdlc escalate answer)`);
  }
  return { findings, questions };
}

const PROMPT = (qs) => `You audit a multi-agent software process. Answer each question independently from the quoted text only.
For each, answer "met", "material_gap" or "unknown", with confidence 0..1 and a one-line why.
Reply with JSON only: {"answers":[{"id":"...","answer":"met|material_gap|unknown","confidence":0.0,"why":"..."}]}

${qs.map((q) => `- id: ${q.id}\n  question: ${q.question}`).join("\n")}`;

function parseAnswers(stdout) {
  let o = JSON.parse(stdout);
  if (typeof o.result === "string") o = JSON.parse(o.result.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  if (!Array.isArray(o.answers)) throw new Error("judge reply has no answers[]");
  return o.answers;
}

export async function judgeFindings(questions, { command = process.env.ASDLC_JUDGE_CMD ?? "claude -p --model haiku --output-format json", threshold = 0.8 } = {}) {
  if (!questions.length) return { alerts: [], uncertain: [] };
  const r = spawnSync(command, { shell: true, input: PROMPT(questions), encoding: "utf8", timeout: 120000 });
  if (r.status !== 0 || r.error) return { alerts: [], uncertain: [], error: `judge failed: ${r.error?.message ?? r.stderr?.slice(0, 300) ?? r.status}` };
  let answers;
  try { answers = parseAnswers(r.stdout); } catch (e) { return { alerts: [], uncertain: [], error: `judge reply unreadable: ${e.message}` }; }
  const byId = new Map(questions.map((q) => [q.id, q]));
  const alerts = [], uncertain = [];
  for (const a of answers) {
    if (!byId.has(a.id)) continue;
    const row = { ...a, question: byId.get(a.id).question };
    if (a.answer === "material_gap" && Number(a.confidence) >= threshold) alerts.push(row);
    else if (a.answer !== "met") uncertain.push(row);
  }
  return { alerts, uncertain };
}
