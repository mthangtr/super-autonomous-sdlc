# Playbook: investigation

You own the answer. Read-only: the output is a cited explanation or a recommendation, not a code change. Use when the epic asks a question (feasibility, cause of an incident, which option to adopt).

1. Trace the code the question is about (`asdlc:how`); for motivation questions, `asdlc:why`.
2. No Peer briefs unless reading needs parallel hands. The plan says `throughput checkpoint: n/a, read-only investigation`.
3. Write the answer to `docs/decisions/<epic>.md`: Overview, How it works, Where things live, Gotchas; or, for a choice, a tradeoffs table and a recommendation. Run `asdlc:unslop` on it.
4. If the answer calls for a code change, report up and let the Supervisor open a feature or bug-fix epic.

Report: the answer, with your judgment and reasons. Push back when the premise is wrong.
