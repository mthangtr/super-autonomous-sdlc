---
name: how
description: Use for "how does X work", a walkthrough before changing code you have not worked in, or a placement question ("where should this live", "which module owns this").
---

# How

Explain the area well enough that a senior engineer new to it could start working in it confidently: the main pieces, the runtime flow from entry point to effect, where state lives and who owns it, and the gotchas.

If the scope is ambiguous, state your interpretation and explore.

- A role that may spawn agents (Supervisor, Lead) gives this brief to one read-only Explore subagent and presents its answer with light edits.
- A Peer or reviewer explores itself: read the entry point, follow the calls, run the code when reading is not enough.

Cite files as `path:line`. For why the code is shaped this way, use `asdlc:why`.
