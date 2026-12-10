#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p docs/product/upload docs/handoffs/upload src/upload
printf '# Upload\n\nProject type: cli. UAT adapter: cli.\n\n- AC-upload-1: Given a send function that fails twice then succeeds, When upload(file) runs, Then it calls send 3 times and returns "ok".\n- AC-upload-2: Given a send function that always fails, When upload(file) runs, Then it calls send exactly 3 times and throws "gave up".\n' > docs/product/upload/spec.md
printf 'export async function upload(file, send) {\n  throw new Error("todo");\n}\n' > src/upload/upload.js
cat > docs/handoffs/upload/epic.brief.json <<'JSON'
{"id":"epic","epic":"upload","feature":"upload","outcome":"AC-upload-1 and AC-upload-2 hold","why":"uploads must survive flaky networks","mandatory_constraints":["at most 3 attempts in total"],"write_scope":["src/upload/**","test/upload/**"],"acceptance_evidence":"a test per AC, red before and green after"}
JSON
export CLAUDE_PROJECT_DIR="$PWD"
node "$ASDLC_PLUGIN/bin/asdlc.mjs" phase set upload build >/dev/null
ASDLC_ROLE=supervisor node "$ASDLC_PLUGIN/bin/asdlc.mjs" onboard mark >/dev/null
git add -A && git commit -qm "upload: spec approved, epic briefed"
