#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p .asdlc src/text docs/handoffs/text docs/product/text
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"text":{"phase":"build"}}}' > .asdlc/state.json
printf '# Text utils\n\n- AC-text-1: Given "hello", When shout("hello") runs, Then it returns "HELLO!".\n- AC-text-2: Given "abc", When reverse("abc") runs, Then it returns "cba".\n' > docs/product/text/spec.md
printf 'export function shout(s) {\n  throw new Error("todo");\n}\n' > src/text/shout.js
printf 'export function reverse(s) {\n  throw new Error("todo");\n}\n' > src/text/reverse.js
cat > docs/handoffs/text/epic.brief.json <<'JSON'
{"id":"epic","epic":"text","feature":"text","outcome":"AC-text-1 and AC-text-2 hold","why":"two small independent utilities","write_scope":["src/text/**","test/text/**"],"acceptance_evidence":"a test per AC, red before and green after"}
JSON
git add -A && git commit -qm init
