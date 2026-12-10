---
name: asdlc-help
description: "Use when the human asks how asdlc works, where something lives, or which skill, playbook or principle fits a situation, or for /asdlc-help."
---

# asdlc help

Answer the human's question about asdlc, point at the file the answer came from, and hand them the exact thing to type when there is one. A help question does not start work. A message that asks for work ("build X", "fix this bug") is not a help question: run it as the Supervisor.

Read the file you route to before you quote it, and trust it when it disagrees with this map.

## Route the question

| They ask | Answer from |
|---|---|
| How a feature runs end to end, who talks to whom | `../supervisor/SKILL.md` (steps), `../protocol/SKILL.md` (SLP table, escalation) |
| Where something is stored, what a file means | the project's `docs/README.md`; `../protocol/SKILL.md` (brief, handoff, evidence, phases) |
| Why an agent was blocked or refused a write | `../protocol/SKILL.md` (who owns what); the hook message names the rule |
| Which skill runs when | `../protocol/SKILL.md`, section Triggers; `.asdlc/bin/asdlc triggers` shows the code triggers that hold right now |
| Which playbook a Lead uses | `../engine/SKILL.md`, section Playbooks, then `../engine/playbooks/<name>.md` |
| Which principle applies | `../engine/SKILL.md`, section Principles, then `../principle-<title>/SKILL.md` |
| How to prove a change works | `../create-verification-skill/SKILL.md`; for races and invariants `../create-formal-verification-skill/SKILL.md` |
| Where a feature stands | `.asdlc/bin/asdlc status`; while away, the Supervisor catches them up with **ketchup** |
| Which model a role runs on | `../protocol/SKILL.md`, Model and effort |

## Check the state that changes the answer

Mention it only when it changes the answer:

- No `.asdlc/` in the repo: asdlc is inert here; `asdlc init` turns it on.
- `asdlc andon status` is not `clear`: nothing spawns until the Supervisor or the human clears it.
- No `.claude/skills/verify-*`: agents have no scripted way to drive the app, so UAT will be INCONCLUSIVE for UI work.

## Answer

Two to six plain sentences: the answer, the file it came from, and what to type next if anything. Run **unslop** on it.
