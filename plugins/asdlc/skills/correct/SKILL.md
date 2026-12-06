---
name: correct
description: Use when the same mistake has happened twice in an asdlc repo (two rejected handoffs, failed UAT or G2 rejections with one cause) - to make it impossible with architecture, types, a lint whose error names the fix, or a test, instead of another prose rule.
---

# Correct

Assume every contributor is an agent that sees only the files it opened, copies the nearest example, and takes the shortest path that compiles. A prose lesson in AGENTS.md is skipped the moment an agent does not read it. Change the repo so the next agent cannot make the mistake.

## Find the mistake class

Group the evidence (handoff rejections, UAT records, review findings, commits that fixed the same thing) into classes. A class counts once it has happened twice.

## Pick the highest level that works

1. **Architecture.** One owner per piece of state, one supported way per task. Hide internals so the wrong import fails. Replace hand-synced lists with one source of truth. Delete the old way an agent would copy.
2. **Types**, so the bad state cannot be written.
3. **A lint or premerge check** whose error message names the file, function or pattern to use instead. If the bad pattern is already common, fail only when a change adds more.
4. **A test** of the behaviour, or a fix to a test that passes when its behaviour breaks.
5. **Prose last**, only for judgment calls nothing can check.

## Record and route

Write `docs/decisions/encode-<slug>.md`:

- **Class**: the mistake, with the evidence ids (handoff, AC, commit).
- **Level**: the level chosen and why each higher one does not work.
- **Check**: where it lives (file, premerge command), and the exact error text the next agent will see.
- **Proof**: the past mistake the check must fail on (a commit or snippet to replay).

The check is product work, so it takes the Supervisor's fast path like any other change: a short spec `docs/product/encode-<slug>/spec.md` whose one AC is "Given the replayed past mistake, When the premerge command runs, Then it fails with the error text above; on main it passes", G1 asked in the same message as the proposal, then one Lead. A Lead with the class inside its own epic briefs it directly. Add a lesson that points at the decision.
