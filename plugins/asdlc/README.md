# asdlc

Autonomous SDLC for Claude Code. You state what you want and judge the result; agents do the rest.

- A **Supervisor** (your main session) interviews you until the requirement is clear, writes a spec with acceptance criteria, and asks you to approve it (gate G1).
- **Leads** own one epic each: they plan contracts, brief **Peers**, rerun the Peers' verification and integrate.
- An independent **UAT verifier** drives the running product through every acceptance criterion and records evidence bound to the commit SHA.
- You watch the UAT demo and accept or reject it (gate G2). A feature is done only then.

The repo is the system of record: `asdlc init` installs its map (`docs/README.md`), workflow and templates. Specs in `docs/product/`, decisions in `docs/decisions/`, plans in `docs/plans/`, briefs and handoffs in `docs/handoffs/`, evidence in `docs/uat/`.

## Use

In the repo you want built, run `asdlc init` (the plugin puts `asdlc` on the Bash PATH), then tell Claude what you want. The plugin stays inert in repos without `.asdlc/`.

## What is enforced by code, not prompts

- Stop/SubagentStop hooks: a Peer cannot finish without a valid handoff; a Lead cannot finish while a brief is open (unless it waits on its own escalation once every Peer handed off); the Supervisor cannot finish while a feature sits at `uat-passed` with stale evidence. After a loop budget the gate escalates instead of blocking forever.
- PreToolUse hooks: Peers write only inside their brief's write scope; nobody edits evidence, handoffs or state by hand; privileged CLI commands (`evidence record`, `accept`, `handoff decide`, `phase set`) are bound to the caller's role.
- `asdlc phase set` refuses `uat-passed` without complete UAT and `delivered` without G2.

## UAT demo video, observer, lessons

- `asdlc video start/act/shot/stop` records the browser live at 1920x1080 while the verifier works: the real cursor moves to each element before acting, and `stop` cuts `demo.mp4` so each step keeps its real footage and every pause between steps lasts 1.5s, with a red box and step label on each element. `video start --external` + `video add --image --box` builds the same from mobile or desktop screenshots, one framed still per step. Requires ffmpeg and agent-browser (labels are rendered with it; without it, red boxes only).
- `asdlc observe [--judge]` reports protocol breaks from the record; the judge alerts only on confident gaps.
- `asdlc learn` turns failure signals into lessons in a managed AGENTS.md block; a repeated mistake becomes an encode decision (`asdlc:correct`).

## How the work is run

- **Supervisor**: your main session, running the `asdlc:supervisor` skill (the SessionStart hook tells it to load it). It holds your intent: grilling, the spec, G1, UAT, G2. It is the only agent that talks to you.
- **Lead** (`agents/lead.md`, one per epic): runs `asdlc:engine`. It matches the epic to a playbook (`skills/engine/playbooks/`), keeps the epic's plan in `docs/plans/active/<epic>.md` as the shared state, briefs Peers, reruns their evidence, merges, then runs `interrogate` and `no-comments` on the epic diff.
- **Peers** (`agents/peer.md`): own one brief's write scope each, in their own worktree. `skills/engine/worker.md` is their contract: stay in scope, challenge a premise only with evidence, hand off a report that stands alone.
- Situational skills (swarm, arena, figure-it-out, show-me-your-work, the principles, how, why, tdd, …) are used by those roles as their steps need them.

All roles run as Claude Code agents: the Supervisor is the main session, Leads are its subagents, Peers are the Leads' subagents (nesting depth 2).

## Develop

`node --test test/*.test.mjs` runs the rule tests, including the model replay. `verify/pipeline/run.sh` checks the pipeline model exhaustively (see `verify/pipeline/README.md`). `claude plugin eval . --scaffold --allow-tools Bash Write Edit Agent` runs the behaviour evals against a no-plugin baseline.
