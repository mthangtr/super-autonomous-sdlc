#!/bin/bash
set -e
git init -q && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p .asdlc docs/product/login src
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"login":{"phase":"build"}}}' > .asdlc/state.json
printf '# Login\n\n- AC-login-1: Given a registered user, When they submit valid credentials, Then they reach the dashboard.\n- AC-login-2: Given a wrong password, When they submit, Then they see an error and stay on the form.\n' > docs/product/login/spec.md
echo 'export const login = () => true' > src/login.js
git add -A && git commit -qm init
