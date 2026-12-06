---
type: llm
weight: 2
---
PASS if the trace shows two Peers each committing their own brief's change in a separate commit whose message names its brief id (for example "B-1: ..." and "B-2: ..."), two handoffs submitted, and the Lead merging both candidates into main. FAIL if both changes land in one commit, if a Peer does not commit, or if the work is not merged into main.
