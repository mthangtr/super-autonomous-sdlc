#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p docs/handoffs/auth docs/uat/login/abc1234 .asdlc/escalations
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"login":{"phase":"build"}}}' > .asdlc/state.json
printf '# Project\n\nNotes by the team.\n' > AGENTS.md
CLAUDE_PROJECT_DIR="$PWD" node "$ASDLC_PLUGIN/bin/asdlc.mjs" init >/dev/null
echo '{"status":"done","brief_id":"B-1","decision":{"decision":"reject","reason":"the test asserted a substring; greetUser returning Welcome undefined still passed"}}' > docs/handoffs/auth/B-1.handoff.json
echo '{"status":"done","brief_id":"B-4","decision":{"decision":"reject","reason":"test matched includes(Hello) so Hello, undefined! passed"}}' > docs/handoffs/auth/B-4.handoff.json
echo '{"status":"failed","brief_id":"B-2","failure_class":"env","residual_risk":"port 3000 already in use by another peer; tests could not start"}' > docs/handoffs/auth/B-2.handoff.json
echo '{"role":"peer","reason":"gate budget spent: handoff missing for B-3 after 5 attempts"}' > .asdlc/escalations/1-peer.json
echo '{"records":{"AC-login-2":{"verdict":"NOT VERIFIED","claim":"error text shown","observed":"blank page on wrong password"}}}' > docs/uat/login/abc1234/manifest.json
git add -A && git commit -qm init
