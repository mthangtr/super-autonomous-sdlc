# asdlc for Paseo

Runs the asdlc Supervisor → Lead → Peer pipeline as Paseo agents and shows it as one tree.

## How it works

Each asdlc role is a Claude agent in Paseo, launched with the label `asdlc.role` and the environment variable `ASDLC_ROLE`. When a Supervisor or Lead starts a child with `paseo run`, Paseo records it as that agent's child. The plugin:

- stores the role on the agent and, on every launch, adds `ASDLC_ROLE`, `ASDLC_AGENT_ID` and `ASDLC_RUNTIME=paseo` and tells the agent to load its role skill;
- answers routine permission requests from asdlc agents (file tools, tests, builds, git commits, the asdlc CLI, `paseo run`), refuses outward or destructive ones (git push, publish, sudo, piping downloads into a shell, hard resets) and leaves every other request to you;
- notifies you when a feature reaches gate G1 (spec ready) or G2 (UAT demo ready);
- adds the sidebar view "asdlc: Supervisor → Lead → Peer". Only the Supervisor row is meant for chatting; the other agents are for watching.

## Setup

Requires the asdlc Claude Code plugin installed for the Claude provider, and Paseo 0.19.2 or later. Select the view in Settings > Sidebar.

## Data and limits

The plugin reads `.asdlc/state.json` in the Supervisor's working directory. It sends nothing off the machine. Paseo cannot lock a running agent's composer, so talking only to the Supervisor is a convention the view and the role skills support, not a lock.
