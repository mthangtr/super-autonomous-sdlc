# Playbook: refactoring

You own the contract. The structure changes, the behaviour does not. A missing feature or a real bug found on the way becomes its own brief; ship the structural change first against the pinned contract.

1. **Pin the behaviour** before anything moves: a characterization test, snapshot or equivalence script over current outputs. Type check and lint are not a pin. No coverage means the pin is the first brief.
2. **Name the target shape**: module layout, types, call graph as you would build them today (`asdlc:architect` across function boundaries). The reshape must delete branches or invalid states, not add indirection.
3. **Subtract before adding.** Dead code, one-caller wrappers, redundant validators and orphan references go first.
4. **Move in small steps**, each keeping the pin green. For an API reshape, migrate every caller and delete the old API in the same wave: no shims, no parallel old and new paths. Check every rename against strings and docs too.
5. **Prove equivalence on the real artifact** (diff old and new outputs, replay a recorded baseline), not "it compiles".
6. **Keep it only if it lowers reader load.** If the diff does not make some code easier to read, revert it.

Report: the structure that changed, the pin, the equivalence proof, what shipped and what was reverted. No new behaviour.
