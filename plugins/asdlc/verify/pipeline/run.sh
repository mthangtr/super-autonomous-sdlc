#!/bin/bash
# Check the pipeline: check.mjs always (exhaustive, no dependencies); TLC too when
# TLA2TOOLS points at tla2tools.jar. Exit non-zero on any violation.
set -e
cd "$(dirname "$0")"
node check.mjs
for m in "rejectReopens=false --mutant gateAllRoles=true" "deliverNeedsAccept=false" "decisionsFinal=false" "leadWaitsOnEscalation=false"; do
  if eval node check.mjs --mutant $m >/dev/null; then echo "mutant $m was NOT caught"; exit 1; fi
  echo "mutant $m caught"
done
if [ -n "${TLA2TOOLS:-}" ]; then
  JAVA="${JAVA:-java}"
  "$JAVA" -cp "$TLA2TOOLS" tlc2.TLC -config Pipeline.cfg -workers auto Pipeline.tla
  if "$JAVA" -cp "$TLA2TOOLS" tlc2.TLC -config PipelineOldG2.cfg Pipeline.tla >/dev/null; then echo "TLC missed the old G2 wedge"; exit 1; fi
  echo "TLC finds the old G2 wedge"
else
  echo "TLC skipped: set TLA2TOOLS=/path/to/tla2tools.jar to model-check Pipeline.tla"
fi
