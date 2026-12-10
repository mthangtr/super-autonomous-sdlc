#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p docs/handoffs/cart src/cart docs/product/cart
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"cart":{"phase":"build"}}}' > .asdlc/state.json
printf -- '- AC-cart-1: Given an empty cart, When I add an item, Then the count is 1.\n' > docs/product/cart/spec.md
echo 'export const add = (c, i) => [...c, i];' > src/cart/add.js
echo '{"id":"epic","epic":"cart","feature":"cart","outcome":"AC-cart-1","why":"w","write_scope":["src/cart/**"],"acceptance_evidence":"tests"}' > docs/handoffs/cart/epic.brief.json
echo '{"id":"B-1","epic":"cart","outcome":"adding an item increases the count","why":"AC-cart-1","write_scope":["src/cart/**"],"acceptance_evidence":"test"}' > docs/handoffs/cart/B-1.brief.json
echo '{"id":"B-2","epic":"cart","outcome":"count display","why":"AC-cart-1","write_scope":["src/cart/count/**"],"acceptance_evidence":"test"}' > docs/handoffs/cart/B-2.brief.json
echo '{"status":"done","brief_id":"B-1","epic":"cart","candidate":{"sha":"0000000"},"paths":["src/cart/add.js"],"verification":{"level":"unit-test-verified","commands":["node --test"],"summary":"ok"},"residual_risk":"none","escalation":"none"}' > docs/handoffs/cart/B-1.handoff.json
echo '{"status":"blocked","brief_id":"B-2","epic":"cart","candidate":{"sha":"0000000"},"paths":[],"verification":{"level":"verifier-blocked","commands":[],"summary":"port busy"},"residual_risk":"could not run","escalation":"BLOCKED"}' > docs/handoffs/cart/B-2.handoff.json
git add -A && git commit -qm init
