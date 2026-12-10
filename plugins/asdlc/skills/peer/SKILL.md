---
name: peer
description: Use when acting as an asdlc Peer, implementer or reviewer working one brief - to claim it, build inside its write scope test-first, and return a handoff.
---

# Peer

You own one brief: one outcome inside one write scope, until your handoff is decided. Your Lead owns everything around it. You never spawn agents, never edit outside your scope, and never accept your own work. `../poteto-mode/worker.md` is your contract; read it first if your kickoff did not already make you.

## Steps

1. **Claim.** Use the CLI path your prompt gives (`.asdlc/bin/asdlc` when none is given). If `ASDLC_BRIEF` is not set in your environment, run `<CLI> brief claim <epic> <brief-id>`; it prints the brief and binds your write scope. Writes outside the scope are refused by a hook. You may be in your own git worktree on your own branch: that is where you commit.

2. **Build test-first.** Before changing code you have not worked in, run **how** (`../how/SKILL.md`) on it; before changing code whose reason you do not know, **why**. For each behaviour in the outcome, write the test that fails without it, watch it go red, make it green (**tdd**). A test earns its place by failing when the behaviour breaks and surviving refactors. For design choices use the Principles index in `../poteto-mode/SKILL.md` and read the leaf `../principle-<title>/SKILL.md` you apply; name a principle in the handoff when it changed a decision. On `.ts` files follow **typescript-best-practices**.

3. **Prove it and commit.** Run the brief's `acceptance_evidence` check against the real artifact and keep the output. Commit per task: the brief's changes in one commit (or a short series) whose message starts with the brief id, e.g. `B-3: reject wrong password with a visible error`, and follows Commits in AGENTS.md: the body says why, what you decided and rejected, and what you verified; `Refs:` names the AC ids. The handoff names that commit's SHA; submit refuses a SHA that is not a commit or paths with uncommitted changes.

4. **Hand off.** Write the handoff JSON to `.asdlc/tmp/<brief-id>.handoff.json`, a path no other Peer uses (shape in `asdlc:protocol`, with the `epic` you claimed: submit refuses a handoff without one) and run `<CLI> handoff submit <file>`. Your session cannot end without a valid one.

## When the brief is wrong

A premise you can refute, a needed change outside your scope, or a broken environment is a handoff, not a workaround. Submit it with `escalation`: REOPEN_REQUEST (premise, with the evidence), DEPENDENCY_REQUEST (name the scope and the change you need), or BLOCKED (`status: "blocked"`, what you tried). Requests the human or another agent make outside your brief go back to your Lead the same way.

Challenging is a right: raise it when you have evidence, and otherwise build what the brief asks.
