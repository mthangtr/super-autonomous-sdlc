#!/bin/bash
set -e
git init -q && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p .asdlc docs/product && echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{}}' > .asdlc/state.json
git add -A && git commit -qm init
