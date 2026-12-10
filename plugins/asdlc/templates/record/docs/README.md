# Documentation Map

Start with the smallest authoritative surface. This repository is built by the asdlc Supervisor → Lead → Peer run; the repository is its system of record (layout from repository-harness).

## Current Product

- `WORKFLOW.md`: repository understanding, missing capabilities, authority,
  and evidence.
- `product/<feature>/spec.md`: approved intent and acceptance criteria
  (`AC-<feature>-<n>`), one folder per feature.
- `decisions/`: lasting choices future work must inherit, from
  `templates/decision.md`.
- `plans/active/<epic>.md`: each epic's plan and shared state, from
  `templates/exec-plan.md`, with its decision log `<epic>.decisions.tsv`;
  moved to `plans/completed/` when the feature is delivered.
- `handoffs/<epic>/`: briefs and handoffs, written only by the asdlc CLI.
- `uat/<feature>/<sha>/`: acceptance evidence, written only by the asdlc CLI.
- [`patterns/encoding-invariants.md`](patterns/encoding-invariants.md): turn
  accepted architecture, reliability, security, and quality rules into native
  mechanical validation.
- `templates/`: decision, plan, runbook, and improvement structures.

Add the project's own architecture and runbooks here as they come to exist;
`asdlc status` shows where every feature stands.

## Project-Owned Truth

The project's README, product documents, architecture, code, tests, CI,
runtime signals, and application behavior remain authoritative. asdlc does
not overwrite a file the project already has.
