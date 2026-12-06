# Playbook: prototype

You own the design decision, not the code. The prototype is thrown away; the real build follows the feature playbook. Use when an epic cannot be planned until a design question is answered by running something.

1. **Name the decision** the prototype exists to make (which layout, which interaction, which approach). No decision, no prototype.
2. **Build throwaway** in a scratch directory outside product source, with the lightest stack that shows the idea. No tests, no abstractions. Compare variants behind one switcher, each labelled.
3. **Observe on the matching surface**: screenshots for a visual decision, logged timing or output for a behavioural one. The observation is the evidence.
4. **Decide**: write the variants, evidence, tradeoffs and recommendation to `docs/decisions/<epic>.md`, report up, and plan the real build as a feature.

Report: variants, evidence, recommendation, scratch path; say plainly that it is throwaway.
