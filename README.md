<!-- prettier-ignore -->
<div align="center">

<img src="docs/images/logo.png" alt="" align="center" height="64" />

# Super Autonomous SDLC

[![Claude Code plugin](https://img.shields.io/badge/Claude_Code-plugin-d97757?style=flat-square)](https://code.claude.com/docs/en/plugins)
[![Paseo plugin](https://img.shields.io/badge/Paseo-%3E%3D0.19.2-3c873a?style=flat-square)](https://paseo.sh)
![Node version](https://img.shields.io/badge/Node.js-%3E%3D22.5-3c873a?style=flat-square)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](plugins/asdlc/LICENSE)

You state what you want and judge the result. Agents do everything in between.

[Overview](#overview) • [Get started](#getting-started) • [Use with Paseo](#use-with-paseo) • [What code enforces](#what-code-enforces) • [Development](#development)

![Flow: a Supervisor branches to two Leads, each to two Peers; their work converges into a reviewed demo video and a check mark](docs/images/banner.png)

</div>

**asdlc** is a Claude Code plugin that runs a whole software development lifecycle with a **Supervisor → Lead → Peer** agent hierarchy. The Supervisor interviews you until the requirement is clear and writes a spec with testable acceptance criteria. Leads plan and integrate, Peers build test-first in parallel git worktrees (whoever spawns an agent picks its model and effort for the work, nothing is fixed per role), and an independent UAT verifier drives the real product and records evidence, including a demo video: a live 1920x1080 recording of the real cursor and clicks, a red box and step label on each element it used, and every pause between steps cut to the same short gap. A feature is done only when every acceptance criterion is verified at the delivered commit **and** you accept the demo.

A companion Paseo plugin, **asdlc-paseo**, runs each role as a visible Paseo agent so you can watch the whole tree work, and talk only to the Supervisor.

> [!TIP]
> The plugin stays inert in any repo without an `.asdlc/` folder, so installing it for your user account does not change your other Claude Code sessions.

## Overview

```mermaid
flowchart LR
    H((You)) <-->|interview, G1, G2| S[Supervisor]
    S -->|epic brief| L1[Lead]
    S -->|epic brief| L2[Lead]
    L1 -->|brief| P1[Peer<br/>worktree]
    L1 -->|brief| P2[Peer<br/>worktree]
    L2 -->|brief| P3[Peer<br/>worktree]
    S -->|feature| U[UAT verifier]
    P1 & P2 & P3 -.->|handoff + commit SHA| L1 & L2
    U -.->|evidence + demo video| S
```

| Role | Does | Never does |
|---|---|---|
| **Supervisor** | Interviews you, writes the spec, splits epics, watches for drift, runs the two human gates, delivers | Edits product code, accepts technical work, briefs Peers directly |
| **Lead** | Writes a contract plan, briefs Peers inside its epic's write scope, reruns their verification, merges one commit per brief | Runs UAT on its own epic, talks to you |
| **Peer** | Builds one brief test-first inside its write scope, commits, returns a handoff | Spawns agents, writes outside its scope, accepts its own work |
| **UAT verifier** | Drives the running product through each acceptance criterion and records evidence | Changes product code |

You take part at exactly two gates: **G1**, approving the spec, and **G2**, watching the UAT demo and accepting or rejecting it.

The repository is the system of record. Specs live in `docs/product/`, decisions in `docs/decisions/`, plans in `docs/plans/`, briefs and handoffs in `docs/handoffs/`, and UAT evidence in `docs/uat/<feature>/<sha>/`. There is no separate task database.

### Features

- **Interview first.** A vague request gets rounds of numbered questions, each with a recommended answer, before any code.
- **Testable specs.** Every user-visible behaviour becomes an `AC-<feature>-<n>` acceptance criterion that a UAT driver can execute.
- **Parallel Peers.** Each implementer works in its own git worktree and branch, commits per task, and the Lead merges one brief at a time.
- **UAT with a demo video.** Web, API, CLI, mobile and desktop adapters; for web, a live 1920x1080 recording with the real cursor, a labelled red box per step, and even pacing however long the agent paused; mobile and desktop get one annotated still per step.
- **Protocol observer.** Code checks the record for broken rules (shared write scopes, out-of-scope handoffs, unanswered escalations, accepted work never merged); an optional LLM judge alerts only on confident gaps.
- **Learning loop.** Rejected handoffs, failed UAT, escalations and G2 rejections become lessons in a managed `AGENTS.md` block, 12 per section. A mistake seen twice becomes a decision to encode it as a check (architecture, type, lint or test) instead of more prose.
- **Playbooks and quality passes.** A Lead picks a playbook by the epic's kind (feature, bug-fix, refactoring, perf-issue, investigation, prototype) and names it in the plan; a bug fix is reproduced red before it is fixed. Before reporting, the Lead runs a comment pass that deletes narration and dead code.

## Getting started

### Prerequisites

- [Claude Code](https://code.claude.com) 2.1.275 or later
- [Node.js](https://nodejs.org) 22.5 or later and [git](https://git-scm.com)
- For UI demo videos: [ffmpeg](https://ffmpeg.org) and agent-browser
- Optional: [Paseo](https://paseo.sh) 0.19.2 or later, to watch the agents

### Install

```bash
claude plugin marketplace add mthangtr/super-autonomous-sdlc
claude plugin install asdlc@super-autonomous-sdlc
```

### Build something

1. Initialize the repo you want built: open Claude Code in it and ask *"run `asdlc init`"* (the plugin puts `asdlc` on Claude's shell PATH). This runs `git init` if needed, creates `.asdlc/` and the `docs/` layout, adds a managed block to `AGENTS.md` with the rules every agent follows (source of truth, root-cause fixes, tests never weakened, commit messages that record why, what needs the human's approval), and commits `asdlc: init`. Rerunning `asdlc init` upgrades that block in place.

2. Tell Claude what you want, for example *"I want a small web app to track my daily habits."* Your session is the Supervisor: answer its questions, approve the spec at G1, and accept or reject the demo at G2.

3. Check progress at any time from a terminal in the repo:

   ```bash
   .asdlc/bin/asdlc status
   ```

> [!NOTE]
> Without Paseo, Leads and Peers run as Claude Code subagents (nesting depth 2). It works, but you cannot watch or address them individually. Use Paseo for that.

## Use with Paseo

1. Install the Paseo plugin from a clone of this repo, then make sure it reports `running`:

   ```bash
   git clone https://github.com/mthangtr/super-autonomous-sdlc && cd super-autonomous-sdlc/plugins/asdlc-paseo
   npm install
   paseo plugin install "$PWD" --id asdlc-paseo
   paseo plugin ls
   ```

   Plugins must be enabled on the daemon (Settings > Plugins). They run unsandboxed, so read the code first.

2. In Paseo, select **Settings > Sidebar > "asdlc: Supervisor → Lead → Peer"**.

3. The plugin adds an "asdlc Supervisor" profile (Claude, Opus) to every model picker by itself when the app loads.

4. In your project's workspace, open a new chat, pick **asdlc Supervisor** in the model picker, and type your request. Only chats started from that profile become Supervisors; any other chat stays an ordinary agent. Profiles are global in Paseo, so the profile shows in every workspace: pick it in a repo that has `.asdlc/` (the Supervisor asks before running `asdlc init` otherwise).

The plugin then:

- gives every asdlc agent its role, id and runtime, tells it to load its role skill, and starts it in Auto mode unless you picked another mode;
- answers routine permission requests (file tools, tests, builds, commits, the asdlc CLI, `paseo run`) and refuses outward or destructive ones (`git push`, publishing, `sudo`, `reset --hard`), which the Supervisor brings to you;
- notifies you when a feature reaches G1 or G2;
- sends the observer's findings to the Supervisor after each Lead turn;
- shows the tree in the sidebar: each project's name with its status beside it ("todo-app  demo ready"), then every agent's status, model and effort, run time and token total. While a turn runs the total climbs live as an estimate (`~`); Paseo gives the exact count when the turn ends. Claude subagents inside an agent (the reviewers, the UAT verifier) have no row: Paseo does not expose them to plugins.

> [!IMPORTANT]
> Paseo cannot lock a running agent's chat box. Talk only to the Supervisor (the bold crown row); Leads and Peers forward anything you send them back to it.

## What code enforces

Rules that matter are checked by hooks and the CLI, not left to prompts:

| Rule | Mechanism |
|---|---|
| No "done" without proof | `Stop`/`SubagentStop` hooks block a Peer with no valid handoff, and anyone while a feature claims `uat-passed` or `delivered` without complete evidence and your recorded G2 acceptance. After a loop budget the gate escalates instead of blocking forever. |
| Evidence binds to the code | UAT records carry the code SHA and artifact checksums; a new product commit invalidates older evidence. |
| Stay in scope | `PreToolUse` hooks limit a Peer to its brief's write scope, and a Lead's briefs to its epic's scope. |
| The record cannot be hand-edited | Direct edits or shell writes to `docs/uat/`, `docs/handoffs/`, `.asdlc/state.json` and the installed CLI are refused. |
| Roles are real | `evidence record`, `accept`, `handoff decide`, `phase set` and `brief write` are bound to the caller's actual role; a self-declared `ASDLC_ROLE=` is refused. |
| Commit per task | `handoff submit` refuses a SHA that is not a commit, or paths with uncommitted changes. |

> [!WARNING]
> Hooks are a strong guard, not a sandbox. The human G2 review of the demo is the final check.

<details>
<summary><strong>CLI reference</strong></summary>

```
asdlc init                                  set up .asdlc/ and the docs layout
asdlc status                                phases, UAT progress, andon
asdlc brief write <file> | claim <epic> <id>
asdlc handoff submit <file> | decide <epic> <brief> accept|reject --reason <text>
asdlc evidence record --feature F --ac AC-F-n --verdict V --claim C --observed O --driver D [--artifact path]...
asdlc uat status <feature>                  exits 0 only when every AC is VERIFIED at the current code SHA
asdlc phase set <feature> <phase>
asdlc accept <feature> --decision accept|reject --note <your words>
asdlc video start <name> <url> | act | shot | stop     annotated UAT demo video (web)
asdlc video start <name> --external | add --image <png> [--box x,y,w,h]   (mobile, desktop)
asdlc observe [--judge] [--json]
asdlc learn collect | mark | add --section S --lesson L --evidence E
asdlc andon on <reason> | off | status
```

Agents run it as `.asdlc/bin/asdlc`, a copy the `SessionStart` hook installs in each project so it works inside sandboxed shells.

</details>

## Repository layout

| Path | Contents |
|---|---|
| [`plugins/asdlc`](plugins/asdlc) | The Claude Code plugin: skills, agents, hooks, CLI, tests, evals |
| [`plugins/asdlc-paseo`](plugins/asdlc-paseo) | The Paseo plugin: launch hooks, permission policy, notifications, sidebar view |
| [`SPEC.md`](SPEC.md) | Product spec and decisions (in Vietnamese) |

## Development

```bash
# Rule tests for the Claude Code plugin
cd plugins/asdlc && node --test test/*.test.mjs

# Behaviour evals against a no-plugin baseline
claude plugin eval . --scaffold --allow-tools Bash Write Edit Agent

# Paseo plugin
cd plugins/asdlc-paseo && npm test && npm run typecheck
```

The eval suite has 13 cases covering the interview, evidence integrity, epic scope, parallel worktrees, UAT for each adapter, the observer, the learning loop, the bug-fix playbook and the comment pass. Cases live in [`plugins/asdlc/evals`](plugins/asdlc/evals).

> [!NOTE]
> The eval sandbox blocks browsers, listening sockets, simulators and `git worktree add`, so some cases there test that the agents report INCONCLUSIVE honestly. Every adapter was also verified with a real headless run: parallel worktrees, web, API, desktop (an Electron app driven over CDP, annotated demo of each click) and mobile (Safari on an iOS simulator, steps opened by deep link: tap automation needs a tool such as idb or Appium on the machine).
