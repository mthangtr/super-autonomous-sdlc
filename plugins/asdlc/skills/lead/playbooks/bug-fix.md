# Playbook: bug-fix

You own the diagnosis. Every shipped line traces to runtime evidence. Use when the epic corrects behaviour that is wrong today.

1. **Reproduce first, yourself**, on the surface where the bug shows: run the code, or write the failing test for the AC, and keep the red output with the wrong value. A bug you cannot reproduce is not fixed yet: synthesize the trigger, tighten conditions, or add logging until it fires. Ask the Supervisor only with a stated reason the surface is out of reach.
2. **Find the cause by elimination.** List the candidate hypotheses (`asdlc:why` for regression history), take the split that rules out the most, get runtime evidence, eliminate. Confirm the surviving mechanism before planning a fix. A change that "might help" is a hypothesis, not a fix, and does not ship.
3. **Brief the fix** with the root cause and the red repro named in the brief. The acceptance evidence is that same repro turning green. Cross a function boundary only after `asdlc:architect`.
4. **Commit order.** The failing test lands before the fix in history (the Peer's series: test commit, then fix commit), so the repro is auditable.
5. **Judge red, then green, yourself.** When judging the handoff, check out the test-only commit and rerun the repro: it must fail with the bug's wrong value. Then rerun it at the candidate SHA: it must pass. A Peer's "it failed first" is a claim; your rerun is the evidence, and it goes in the `handoff decide` reason.
6. **Verify on the same surface.** The original repro passes and the rest of the suite stays green. Unit tests show branch behaviour, not bug absence.

Report: what was broken, the root cause, the fix, and this line filled in from your own reruns: `Repro: <command> failed at <test commit> with <actual value>, passes at <sha>`. Supervisors relay that line unchanged.
