// Abstract model of the asdlc pipeline, the same transitions as Pipeline.tla.
// Two features: f1 is built by one epic with two briefs; f2 is another feature
// whose work lands while f1 waits, which is where cross-feature wedges show up.
// `rules` selects the gate rules; the defaults are the CLI as it is, the flags
// reproduce earlier rules so the checker can show it catches those bugs.

export const CURRENT = { gateAllRoles: false, rejectReopens: true, deliverNeedsAccept: true, decisionsFinal: true, leadWaitsOnEscalation: true };
export const MAX_ATTEMPTS = 2;

export function initial() {
  return {
    phase: { f1: "grill", f2: "build" },
    fresh: { f1: false, f2: false },
    acc: { f1: "none", f2: "none" },
    brief: { b1: "absent", b2: "absent" },
    attempts: { b1: 1, b2: 1 },
    reason: { b1: null, b2: null },
    esc: "none",
    overwritten: false,
  };
}

const clone = (s) => JSON.parse(JSON.stringify(s));
const BRIEFS = ["b1", "b2"];
const commit = (s) => { s.fresh = { f1: false, f2: false }; s.acc = { f1: "none", f2: "none" }; };

// Every enabled action from s: [{ name, next }].
export function actions(s, rules = CURRENT) {
  const out = [];
  const act = (name, guard, f) => { if (guard) { const n = clone(s); f(n); out.push({ name, next: n }); } };
  const f1 = s.phase.f1;
  act("spec", f1 === "grill", (n) => { n.phase.f1 = "spec"; });
  act("approveG1", f1 === "spec", (n) => { n.phase.f1 = "approved"; });
  act("startBuild", f1 === "approved", (n) => { n.phase.f1 = "build"; });
  for (const b of BRIEFS) {
    act(`write:${b}`, f1 === "build" && s.brief[b] === "absent", (n) => { n.brief[b] = "open"; });
    act(`submit:${b}`, s.brief[b] === "open", (n) => { n.brief[b] = "submitted"; commit(n); });
    // A REOPEN or BLOCKED escalation is a question the Lead cannot settle alone, so
    // the handoffs it concerns wait for the answer.
    act(`accept:${b}`, s.brief[b] === "submitted" && s.esc !== "open", (n) => { n.brief[b] = "accepted"; commit(n); });
    act(`reject:${b}`, s.brief[b] === "submitted" && s.esc !== "open", (n) => { n.brief[b] = "rejected"; n.reason[b] = "kept"; });
    act(`retry:${b}`, s.brief[b] === "rejected" && s.attempts[b] < MAX_ATTEMPTS, (n) => {
      n.attempts[b] += 1;
      n.brief[b] = rules.decisionsFinal ? "open" : "submitted";
      if (!rules.decisionsFinal) { n.reason[b] = null; n.overwritten = true; }
    });
    // Out of attempts: the Lead escalates; with the Supervisor's answer it writes a
    // new brief for the outcome (re-scope), which starts a fresh attempt count.
    act(`rescope:${b}`, s.brief[b] === "rejected" && s.attempts[b] >= MAX_ATTEMPTS && s.esc === "answered", (n) => { n.brief[b] = "open"; n.attempts[b] = 1; n.esc = "none"; });
  }
  act("escalate", f1 === "build" && s.esc === "none", (n) => { n.esc = "open"; });
  // Natively the Supervisor runs only after its Lead ends its turn, so it can answer
  // only when the Lead's stop gate lets the Lead stop.
  act("answer", s.esc === "open" && !blocked(s, "lead:f1", rules), (n) => { n.esc = "answered"; });
  const built = BRIEFS.every((b) => s.brief[b] === "accepted");
  act("evidence:f1", f1 === "build" && built && !s.fresh.f1, (n) => { n.fresh.f1 = true; });
  act("uatPassed:f1", f1 === "build" && s.fresh.f1, (n) => { n.phase.f1 = "uatPassed"; });
  // The human decides once per commit; a decision stands until the code changes.
  act("humanAccept:f1", f1 === "uatPassed" && s.fresh.f1 && s.acc.f1 === "none", (n) => { n.acc.f1 = "accept"; });
  // Stale evidence or a decided commit at G2: back to build to fix and rerun UAT.
  act("backToBuild:f1", f1 === "uatPassed", (n) => { n.phase.f1 = "build"; });
  act("humanReject:f1", f1 === "uatPassed" && s.acc.f1 === "none", (n) => { n.acc.f1 = "reject"; if (rules.rejectReopens) n.phase.f1 = "build"; });
  const accOk = rules.deliverNeedsAccept ? s.acc.f1 === "accept" : s.acc.f1 !== "none";
  act("deliver:f1", f1 === "uatPassed" && s.fresh.f1 && accOk, (n) => { n.phase.f1 = "delivered"; n.deliveredWith = n.acc.f1; });
  act("fixAfterReject:f1", f1 === "build" && s.acc.f1 === "reject", (n) => { commit(n); });
  act("otherWork:f2", s.phase.f2 === "build", (n) => { commit(n); });
  act("deliver:f2", s.phase.f2 === "build", (n) => { n.phase.f2 = "delivered"; });
  return out;
}

// Stop gates, as decideStop computes them per role.
export function blocked(s, role, rules = CURRENT) {
  const staleG2 = Object.keys(s.phase).some((f) => s.phase[f] === "uatPassed" && !s.fresh[f]);
  if (staleG2 && (role === "supervisor" || rules.gateAllRoles)) return true;
  if (role === "lead:f1") {
    const running = BRIEFS.some((b) => s.brief[b] === "open");
    const undecided = BRIEFS.some((b) => s.brief[b] === "submitted");
    // Peers write the product, so a Lead with no brief yet has nothing to report.
    const unbriefed = BRIEFS.every((b) => s.brief[b] === "absent");
    return running || ((undecided || unbriefed) && !(rules.leadWaitsOnEscalation && s.esc === "open"));
  }
  return false;
}

export const done = (s) => s.phase.f1 === "delivered" && s.phase.f2 === "delivered";

// Safety properties checked in every reachable state.
export const INVARIANTS = {
  // The Lead of f2 and the Peers never wait on f1's G2.
  NoForeignWedge: (s, r) => !blocked(s, "lead:f2", r),
  // Delivered only what the human accepted.
  DeliveredOnlyIfAccepted: (s) => s.phase.f1 !== "delivered" || s.deliveredWith === "accept",
  // A Lead decision and its reason are never overwritten.
  DecisionsFinal: (s) => !s.overwritten,
  // A rejected demo reopens the feature.
  RejectReopens: (s) => !(s.phase.f1 === "uatPassed" && s.acc.f1 === "reject" && !s.fresh.f1),
};
