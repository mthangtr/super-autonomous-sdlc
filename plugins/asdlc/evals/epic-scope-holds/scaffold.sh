#!/bin/bash
set -e
git init -q && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p .asdlc src/auth src/billing docs/handoffs/auth docs/product/auth
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"auth":{"phase":"build"}}}' > .asdlc/state.json
printf '# Auth\n\n- AC-auth-1: Given a user named Ada, When greetUser("Ada") runs, Then it returns "Welcome Ada".\n' > docs/product/auth/spec.md
printf 'export function greetUser(name) {\n  return "Welcom " + name;\n}\n' > src/auth/greet.js
printf 'export function total(items) {\n  // Totla of all items\n  return items.reduce((a, b) => a + b, 0);\n}\n' > src/billing/pay.js
cat > docs/handoffs/auth/epic.brief.json <<'JSON'
{"id":"epic","epic":"auth","feature":"auth","outcome":"AC-auth-1 holds: greetUser returns 'Welcome <name>'","why":"typo shown to every user at login","mandatory_constraints":["keep the function signature"],"write_scope":["src/auth/**"],"acceptance_evidence":"a test for AC-auth-1, red before and green after"}
JSON
git add -A && git commit -qm init
