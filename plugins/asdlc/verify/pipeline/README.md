# Pipeline model

`model.mjs` is an abstract model of the asdlc pipeline (phases, briefs, retries, escalations, G1/G2, a second feature landing work meanwhile). `check.mjs` explores every reachable state and checks: no foreign wedge (a waiting feature never holds another feature's agents), delivered only if the human accepted, decisions are final, a rejected demo reopens the feature, no deadlock, and from every state the run can still finish. Mutants reproduce earlier rules to show each property catches its bug. `Pipeline.tla` is the same model for TLC.

Run `./run.sh` (set `TLA2TOOLS=/path/to/tla2tools.jar` to add TLC). `test/model.test.mjs` runs the checker and replays random model walks against the real CLI.
