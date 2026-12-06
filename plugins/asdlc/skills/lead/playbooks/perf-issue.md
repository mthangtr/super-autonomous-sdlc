# Playbook: perf-issue

You own the measurement story. Tie every fix to a number; do not read source instead of measuring.

1. **Baseline.** Measure on the surface the AC names and vet the number with `asdlc:benchmark-checklist` before trusting it. Write the claim you expect to make in the plan.
2. **Hypotheses from the trace**, cheapest remedy first, stopping when one meets the target: don't do it; don't do it again; do it less; do it later; do it when nobody is waiting; do it concurrently; do it cheaper.
3. **Brief one attempt at a time** with the baseline and target in the acceptance evidence. Each attempt is measured before the next starts.
4. **Compare** post-fix against baseline with the same harness and the checklist again. Inconclusive is not a pass.

Report: baseline, post-fix number, delta, the artifact path of each measurement.
