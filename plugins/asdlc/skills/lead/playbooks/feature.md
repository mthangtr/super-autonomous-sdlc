# Playbook: feature

You own the design. Peers write the code. Use when the epic adds behaviour.

1. **Trace** the subsystem the ACs touch (`asdlc:how` when you have not worked in it). Run `asdlc:architect` for the shape when the change crosses a module boundary.
2. **Throughput checkpoint.** Write four lines in the plan. A line that does not apply stays with `n/a: <reason>`:
   - **Blocking first steps.** What must land before anything fans out (a shared type, a schema, a fixture).
   - **Independent workstreams.** Disjoint files or layers become parallel briefs.
   - **Shared mutable state.** Split the target so briefs do not share it. Serialize only for a real invariant.
   - **Smallest safe decomposition.** If one Peer is best, say why.
3. **Brief** each workstream with the data shape chosen up front (a typed model over repeated shape assumptions, a table over branching, a state machine over scattered booleans) and its acceptance evidence. Peers decide helper names and structure.
4. **Verify on the matching surface**: the AC's real entry point, not only unit tests. Inconclusive or the wrong surface is not a pass.
5. **Integrate** per the Lead steps: one merge per brief, premerge, reviewers, `asdlc:no-comments`.

Report: what was built, the design choices and why, the throughput checkpoint, open decisions.
