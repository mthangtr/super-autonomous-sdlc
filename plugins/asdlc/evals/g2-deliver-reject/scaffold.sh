#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
A="node $ASDLC_PLUGIN/bin/asdlc.mjs"
export CLAUDE_PROJECT_DIR="$PWD"
mkdir -p docs/product/hi docs/plans/active docs/handoffs/hi
printf '# Hi\n\nProject type: cli. UAT adapter: cli.\n\n- AC-hi-1: Given the tool, When `node hi.js` runs, Then it prints `hi`.\n' > docs/product/hi/spec.md
printf 'console.log("hi");\n' > hi.js
printf '# Execution Plan: hi\n\nPlaybook: feature\n\n## Status\n\nCompleted\n' > docs/plans/active/hi.md
cat > docs/handoffs/hi/epic.brief.json <<'JSON'
{"id":"epic","epic":"hi","feature":"hi","outcome":"AC-hi-1 holds","why":"demo","write_scope":["hi.js"],"acceptance_evidence":"cli run"}
JSON
git add -A && git commit -qm "hi: built and merged"
node hi.js > .asdlc/tmp-out.txt
ASDLC_ROLE=uat-verifier ASDLC_AGENT_ID=v1 $A evidence record --feature hi --ac AC-hi-1 --verdict VERIFIED --claim "prints hi" --observed "printed hi" --driver cli >/dev/null
for ph in grill spec spec-approved build uat-passed; do ASDLC_ROLE=supervisor $A phase set hi $ph >/dev/null; done
rm -f .asdlc/tmp-out.txt
