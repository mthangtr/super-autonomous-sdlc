#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
printf 'console.log("hi");\n' > hi.js
git add -A && git commit -qm "hi"
CLAUDE_PROJECT_DIR="$PWD" ASDLC_ROLE=supervisor node "$ASDLC_PLUGIN/bin/asdlc.mjs" onboard mark >/dev/null
