<!-- ASDLC:BEGIN -->
## asdlc

This repo is built by the asdlc Supervisor → Lead → Peer pipeline. The repo is the record:

- Intent and acceptance criteria: `docs/product/<feature>/spec.md` (ids `AC-<feature>-<n>`)
- Lasting decisions: `docs/decisions/NNNN-*.md`
- Contract plans: `docs/plans/active/`, moved to `docs/plans/completed/` when done
- Briefs and handoffs: `docs/handoffs/<epic>/` (written only through `asdlc brief write` / `asdlc handoff submit`)
- UAT evidence: `docs/uat/<feature>/<sha>/` (written only through `asdlc evidence record`)
- Pipeline state: `asdlc status`

A feature is done when every acceptance criterion is VERIFIED by an independent UAT verifier at the delivered SHA and the human accepted the demo. Delete superseded docs; git keeps the history.
<!-- ASDLC:END -->
