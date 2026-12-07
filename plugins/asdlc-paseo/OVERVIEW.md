# asdlc for Paseo

Runs the asdlc Supervisor → Lead → Peer pipeline as Paseo agents and shows it as one tree.

## How it works

A Supervisor is a chat started from the "asdlc Supervisor" profile, which the plugin adds to Paseo's global profile list when the app loads. Leads and Peers are Claude agents the Supervisor and Leads start with `paseo run`, with the label `asdlc.role` and the environment variable `ASDLC_ROLE`; Paseo records each as its parent's child. The plugin:

- stores the role in the agent's metadata (at creation from `ASDLC_ROLE` or the profile, else at first open from the label), starts asdlc agents in Auto mode unless another mode was picked, and on every launch adds `ASDLC_ROLE`, `ASDLC_AGENT_ID` and `ASDLC_RUNTIME=paseo` and tells the agent to load its role skill;
- answers routine permission requests from asdlc agents (file tools, tests, builds, git commits, the asdlc CLI, `paseo run`), refuses outward or destructive ones (git push, publish, sudo, piping downloads into a shell, hard resets) and leaves every other request to you;
- notifies you when a feature reaches gate G1 (spec ready) or G2 (UAT demo ready);
- keeps each asdlc agent's token total in its metadata, adding every turn's usage when the turn ends;
- adds the sidebar view "asdlc: Supervisor → Lead → Peer": per Supervisor its project's name with the status beside it, then the agent tree with status, model and effort, run time and tokens (a live estimate while a turn runs). Only the Supervisor row is meant for chatting; the other agents are for watching.

## Setup

Requires the asdlc Claude Code plugin installed for the Claude provider, and Paseo 0.19.2 or later. Select the view in Settings > Sidebar.

## Data and limits

The plugin reads `.asdlc/state.json` in the Supervisor's working directory, writes the "asdlc Supervisor" profile into Paseo's global config, and writes the role and token total into each asdlc agent's metadata. It sends nothing off the machine. Token totals count only turns that ended while the plugin was running. Claude subagents inside an agent (reviewers, the UAT verifier) are not listed, because Paseo does not expose them to plugins. Paseo cannot lock a running agent's composer, so talking only to the Supervisor is a convention the view and the role skills support, not a lock.
