<!-- ASDLC:BEGIN -->
## asdlc

This repo is built by the asdlc Supervisor → Lead → Peer (SLP) run. The repo is the record; `docs/README.md` maps it and `docs/WORKFLOW.md` covers authority, missing capabilities and evidence:

- Intent and acceptance criteria: `docs/product/<feature>/spec.md` (ids `AC-<feature>-<n>`)
- Lasting decisions: `docs/decisions/NNNN-*.md`, from `docs/templates/decision.md`
- Epic plans, each epic's shared state: `docs/plans/active/<epic>.md` from `docs/templates/exec-plan.md`, with `<epic>.decisions.tsv`; moved to `docs/plans/completed/` when done
- Briefs and handoffs: `docs/handoffs/<epic>/` (written only through `asdlc brief write` / `asdlc handoff submit`)
- UAT evidence: `docs/uat/<feature>/<sha>/` (written only through `asdlc evidence record`)
- Pipeline state: `asdlc status`

A feature is done when every acceptance criterion is VERIFIED by an independent UAT verifier at the delivered SHA and the human accepted the demo. Delete superseded docs; git keeps the history.

### Source of truth

- Priority: the approved spec > accepted decisions > tests > existing code. When sources conflict, follow the higher one and report the conflict.
- Existing code is not proof a pattern is intended.
- A solution named in a task is a candidate, not a requirement. If evidence shows it does not serve the outcome, stop and report with the evidence.
- A scope that is changing has one owner until its handoff is decided. Do not edit another owner's scope; ask its owner through your Lead.

### Writing code

- Before changing code, read its history (`git log -- <path>`, `git blame`, `git log --grep=<id>`) to recover the decisions behind it.
- Fix root causes. Do not mask a problem with sleeps, retries, swallowed errors or flags. If the right fix is hard, say so.
- Inside the repo, replace old code outright: no internal compatibility layers or fallbacks. Anything crossing a deployed boundary (database schema, stored data, public APIs, event schemas, external clients) needs a migration compatible with the previous release.
- Standard library and existing dependencies first; a mature library for hard concerns (auth, crypto, parsing, dates, money) instead of hand-rolling. Justify every new dependency in your report.
- Note unrelated problems in your report instead of fixing them.

### Tests

- Never delete, weaken or skip a test, and never special-case inputs, to make tests pass. If a test contradicts the spec, leave it failing and report it.
- Tests assert behaviour from the spec, not the shape of the implementation, and name the AC id they prove.
- Done means the checks pass and the changed flow was exercised in the running product. Report a flow you could not exercise as unverified, and a check with no known command as not run.

### Commits

Commit history is the system of record for why code is the way it is. Write each message for a future agent reading that history:

- Subject: imperative, at most 72 characters, naming the outcome. A Peer's starts with its brief id.
- Body: why the change exists, the decisions made and alternatives rejected, what was verified and what was not.
- Trailers: `Refs:` with the AC and decision ids served, `Plan:` with the plan path when there is one.
- A merge commit names the brief it merges and how any conflict was resolved.

History ranks below the spec and decisions: a lasting decision still goes to `docs/decisions/`, and the commit references it.

### Stop and ask before

- Changing an approved spec or an accepted decision. Propose it and keep working on what does not depend on it.
- Deploys, and migrations against any non-local database.
- Deleting data or files git cannot restore.
- Force-pushing a shared branch, or pushing at all without the human's request.
- Messages to people outside the run.

Never commit credentials.
<!-- ASDLC:END -->
