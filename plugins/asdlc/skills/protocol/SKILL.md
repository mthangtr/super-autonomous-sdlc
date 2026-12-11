---
name: protocol
description: Use when writing or reading an asdlc brief, handoff or UAT evidence record, or choosing a verification level or escalation token.
---

# asdlc protocol

The repo is the record. Briefs, handoffs and evidence are JSON written only through the `asdlc` CLI, which validates them; `asdlc --help` lists every command. Hooks refuse direct edits to `docs/uat/`, `docs/handoffs/` and `.asdlc/state.json`.

## SLP: who owns what

asdlc runs SLP (Supervisor – Lead – Peer). Roles are authority, not personas.

| Role | Owns | Talks to |
|---|---|---|
| Human | goals, priorities, trade-offs; G1 and G2 | Supervisor |
| Supervisor | intent: the spec, cross-epic drift, escalations it is allowed to settle | human, Leads; a Peer only to ask, never to redirect |
| Lead | one epic's shared state (`docs/plans/active/<epic>.md`), the split into briefs, every accept/reject, integration | Supervisor, its Peers |
| Peer | one brief's write scope until its handoff is decided | its Lead, through the handoff |

- A scope that is changing has exactly one owner until an explicit handoff. Nobody else edits it; a bug found there is a DEPENDENCY_REQUEST to its owner.
- The right to challenge is not a duty to challenge. A REOPEN_REQUEST needs evidence; without it, build what the brief asks.
- A change of direction lands in the Lead's plan before any brief that depends on it, whoever raised it.
- Escalation runs Peer → Lead → Supervisor → human. A Peer escalates in its handoff; a Lead or the UAT verifier with `asdlc escalate <epic> --kind K --reason R`; the Supervisor answers with `asdlc escalate answer <file>`. Each level settles what its authority covers and sends up only what changes the goal, the cost or an approved decision.
- A challenge ends in a decision (change the plan, or keep it with a reason), not in an open argument.
- A report stands alone: the reader must not need the writer's transcript to act on it.

## Triggers

The one place that decides when a situational skill runs. *code*: `asdlc triggers` computes it from the record (the SessionStart hook prints the Supervisor's; a Lead runs `asdlc triggers --role lead`). *judgment*: the role checks the condition at the step named. Each call site in a role skill is one line, `Triggers: \`<skill>\``, pointing here; load the skill with the Skill tool (`asdlc:<skill>`). Skills the Supervisor runs only read and propose: what the human approves is written by a maintenance epic (`asdlc:supervisor`, Maintenance epics). Skills marked "Peer" run in a Peer with a brief from the Lead.

| Skill | Called from | When | Condition | Kind |
|---|---|---|---|---|
| `onboard-repository` | supervisor | before the first grill | the repo has tracked code outside `docs/` and `.asdlc/` and was never onboarded; read-only pass, then `asdlc onboard mark`; the proposal is shown to the human and approved items are applied by a maintenance epic | code |
| `audit-onboarding-proposal` | supervisor | right after onboarding proposes changes | a proposal exists; a fresh `asdlc:reviewer` audits it before anything is applied | judgment |
| `recall` | supervisor | session start | a feature is past `grill` and not `delivered`; rebuild from the record first (`asdlc status`, plans, handoffs, escalations), transcripts only if the record is not enough | code |
| `reframe` | supervisor | step 1, grill | the request names a solution (a tool, a technique) instead of an outcome, or uses vague domain words | judgment |
| `sharpen` | supervisor | step 3, before G1 | an AC's Then cannot be measured, or the whole spec could be met by a shallower change | judgment |
| `asdlc-help` | supervisor | any time | the human asks how asdlc works or which skill fits | judgment |
| `ketchup` | supervisor | the human comes back mid-run | product commits landed after the human last answered (`human_at`) | code |
| `ketchup-video` | supervisor | step 7, before the demo | the feature spans 2+ epics or more than 20 product commits since G1 | code |
| `teach` | supervisor | step 7 or 8 | the human asks how or why something works, or the feature moved a module boundary | judgment |
| `sharpen` | lead | step 3, before `brief write` | the brief's outcome could be met by a shallower change than the epic needs | judgment |
| `engineering-wisdom` | lead | step 2, with **architect** | two or more designs compete; record the choice in the plan's Decisions | judgment |
| `statechart` | lead | step 2, before the first brief | the plan's contracts include a state machine, a protocol, retries, or several writers | judgment |
| `create-formal-verification-skill` | lead | after `statechart` | statechart found a property worth keeping and there is no `.claude/skills/verify-formal-*`; Peer with a brief whose scope includes `.claude/skills/**` | judgment |
| `maintain-formal-verification-skill` | lead | step 5, after merges | the epic's commits changed a path in a `verify-formal-*` skill's `covers`; Peer with a brief | code |
| `reflect` | learn | step 4 | a mistake class traces to a project skill that taught it; the human approves the edit, a maintenance epic makes it | judgment |
| `no-prose` | learn | step 4, or session start when `asdlc triggers` lists it | a lessons section in `AGENTS.md` has 10+ lines; the checks and pruning it proposes are made by a maintenance epic | code |
| `improve-workflow` | learn | step 4 | a signal repeats although a lesson about it already exists; its improvement and rerun go through a maintenance epic | judgment |
| `automate-me` | learn | step 4 | the same correction from the human appears in 2+ features; the human approves the draft, a maintenance epic writes it | judgment |
| `make-bot-ui` | manual | when the human asks | outside the asdlc flow | manual |

## Brief (down: Supervisor → Lead, Lead → Peer)

```json
{
  "id": "B-3",
  "epic": "auth",
  "outcome": "Login rejects a wrong password with a visible error",
  "why": "AC-auth-2; users currently see a blank page",
  "mandatory_constraints": ["verified: sessions stay cookie-based"],
  "current_design": "validate in the existing LoginForm action (challengeable)",
  "write_scope": ["src/auth/**", "test/auth/**"],
  "dependencies": [],
  "acceptance_evidence": "e2e test for AC-auth-2 red before, green after",
  "reopen_condition": "the session model has to change",
  "budget": { "rounds": 3 }
}
```

Separate the goal, the constraints that are truly mandatory, and the design you currently prefer; label the last one challengeable.

## Model and effort

Whoever spawns an agent picks its model and effort for that work and passes both in the spawn; nothing is fixed per role.

| The work | Model | Effort |
|---|---|---|
| crosses modules, unclear design, security or data integrity, or a Lead coordinating several Peers | Opus | high; xhigh when a wrong call is costly to undo |
| a typical change inside one module | Sonnet | medium |
| mechanical: config, renames, docs, fixtures | Sonnet, or Haiku when trivial | low |

When unsure: a Lead on Opus at high, a Peer or reviewer on Sonnet at medium. Raise the effort on a retry that failed on reasoning, never on one that failed on the environment. Effort is one of low, medium, high, xhigh, max. Agent tool: `model: opus|sonnet|haiku|fable`, `effort: <effort>`.

## Handoff (up: Peer → Lead)

One handoff per brief id. Once the Lead decides it, it is final; a retry gets a new brief id from `asdlc brief retry`, with `retry_of` naming the original.


```json
{
  "status": "done",
  "brief_id": "B-3",
  "epic": "auth",
  "candidate": { "branch": "peer/b-3", "sha": "<git rev-parse HEAD>" },
  "paths": ["src/auth/login.ts", "test/auth/login.e2e.ts"],
  "verification": { "level": "e2e-verified", "commands": ["npm run test:e2e -- login"], "summary": "red before (1 failed), green after (14 passed)" },
  "residual_risk": "rate limiting untested",
  "escalation": "none"
}
```

- `status`: done | failed | blocked. `failed` also needs `failure_class`: cap-hit | env | network | tool-error | unknown.
- `verification.level`, weakest to strongest: type-check-only, unit-test-verified, e2e-verified, live-uat-verified. `verifier-blocked` means the environment stopped the check; it is not a weak pass. Reading a diff is not verification.
- `escalation`: none | REOPEN_REQUEST (a premise is wrong, evidence attached) | DEPENDENCY_REQUEST (needs a change in another scope) | BLOCKED.

## UAT evidence

Recorded per AC by the UAT verifier with `.asdlc/bin/asdlc evidence record`; stored in `docs/uat/<feature>/<code-sha>/manifest.json` with checksummed artifacts. A feature is complete when `.asdlc/bin/asdlc uat status <feature>` exits 0: every AC VERIFIED at the current code SHA. A new product commit invalidates older evidence.

## Git

Every task is a commit: a Peer commits its brief's changes with the brief id in the message, and its handoff names the SHA. Implementer Peers work in their own worktree and branch; the Lead merges accepted candidates one brief at a time. The record (`.asdlc/`, `docs/handoffs/`, `docs/uat/`) lives in the main checkout, and the CLI finds it from any worktree.

## Phases

grill → spec → spec-approved (G1) → build → uat-passed → delivered (G2). `.asdlc/bin/asdlc phase set` refuses uat-passed without complete UAT and delivered without the human's recorded acceptance. `spec-approved` records `g1_sha` and `human_at`; a G2 reject (`asdlc accept … --decision reject`) puts the feature back to `build` by itself.

## Observer and lessons

`asdlc observe` checks the record for protocol breaks code can decide: two open briefs sharing a write scope, a handoff touching paths outside its brief, a handoff without a brief, an escalation nobody answered, an accepted candidate not merged. `--judge` adds an LLM pass over atomic questions (is a brief an outcome or a pre-chosen implementation; does an ACCEPT cite a rerun), alerting only on confident gaps. `asdlc learn` turns failure signals into lessons in AGENTS.md (see `asdlc:learn`).

## Andon

`.asdlc/bin/asdlc andon on <reason>` stops all spawning; anyone may raise it when continuing would waste work or cause harm. The Supervisor or human clears it.
