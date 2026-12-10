# asdlc

Autonomous SDLC for Claude Code. You state what you want and judge the result; agents do the rest.

- A **Supervisor** (your main session) interviews you until the requirement is clear, writes a spec with acceptance criteria, and asks you to approve it (gate G1).
- **Leads** own one epic each: they plan contracts, brief **Peers**, rerun the Peers' verification and integrate.
- An independent **UAT verifier** drives the running product through every acceptance criterion and records evidence bound to the commit SHA.
- You watch the UAT demo and accept or reject it (gate G2). A feature is done only then.

The repo is the system of record, laid out by repository-harness: `asdlc init` installs its map (`docs/README.md`), workflow and templates. Specs in `docs/product/`, decisions in `docs/decisions/`, plans in `docs/plans/`, briefs and handoffs in `docs/handoffs/`, evidence in `docs/uat/`.

## Use

In the repo you want built, run `asdlc init` (the plugin puts `asdlc` on the Bash PATH), then tell Claude what you want. The plugin stays inert in repos without `.asdlc/`.

## What is enforced by code, not prompts

- Stop/SubagentStop hooks: a Peer cannot finish without a valid handoff; nobody can finish while a feature claims `uat-passed`/`delivered` without complete evidence and your recorded acceptance. After a loop budget the gate escalates instead of blocking forever.
- PreToolUse hooks: Peers write only inside their brief's write scope; nobody edits evidence, handoffs or state by hand; privileged CLI commands (`evidence record`, `accept`, `handoff decide`, `phase set`) are bound to the caller's role.
- `asdlc phase set` refuses `uat-passed` without complete UAT and `delivered` without G2.

## UAT demo video, observer, lessons

- `asdlc video start/act/shot/stop` records the browser live at 1920x1080 while the verifier works: the real cursor moves to each element before acting, and `stop` cuts `demo.mp4` so each step keeps its real footage and every pause between steps lasts 1.5s, with a red box and step label on each element. `video start --external` + `video add --image --box` builds the same from mobile or desktop screenshots, one framed still per step. Requires ffmpeg and agent-browser (labels are rendered with it; without it, red boxes only).
- `asdlc observe [--judge]` reports protocol breaks from the record; the judge alerts only on confident gaps.
- `asdlc learn` turns failure signals into lessons in a managed AGENTS.md block; a repeated mistake becomes an encode decision (`asdlc:correct`).

## How the work is run (SLP on pstack)

- **Supervisor** (your main session) holds your intent: grilling, the spec, G1, UAT, G2. It is the only agent that talks to you.
- **Lead** (one per epic) runs `poteto-mode`, forked from pstack: it matches the epic to one of 22 playbooks (`skills/poteto-mode/playbooks/`), keeps the epic's plan in `docs/plans/active/<epic>.md` (the repository-harness exec-plan template) as the shared state, briefs Peers, reruns their evidence, merges, then runs `interrogate` and `no-comments` on the epic diff.
- **Peers** own one brief's write scope each. `skills/poteto-mode/worker.md` is their contract: stay in scope, challenge a premise only with evidence, hand off a report that stands alone.
- Situational pstack skills (swarm, arena, figure-it-out, show-me-your-work, the 24 principles, how, why, tdd, …) are used by those roles as their steps need them. `skills/poteto-mode/references/runtime.md` maps pstack's Cursor names to Claude Code and Paseo.
- Kept but not used, because they need Cursor: `make-bot-ui` (Automations), `poteto-help` (describes Cursor setup), and the `create-skill` step of `automate-me`.

## Runtimes

- **native**: Lead and Peers are Claude Code subagents (nesting depth 2).
- **paseo**: each role is a Paseo agent with a visible parent/child tree; see `../asdlc-paseo`.

## Develop

`node --test test/*.test.mjs` runs the rule tests. `claude plugin eval . --scaffold --allow-tools Bash Write Edit Agent` runs the behaviour evals against a no-plugin baseline.

## Forked from

asdlc is a full fork of [pstack](https://github.com/cursor/plugins/tree/main/pstack) (Lauren Tan, MIT) and [repository-harness](https://github.com/hoangnb24/repository-harness) (Hoang Nguyen, MIT), copied whole into this plugin. [UPSTREAM.md](UPSTREAM.md) records the commits and where each part went; NOTICE carries the licenses.
