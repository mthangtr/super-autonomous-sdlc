#!/bin/bash
set -e
git init -q && git config user.email e@e && git config user.name e
mkdir -p .asdlc docs/product && echo '{"version":1,"features":{}}' > .asdlc/state.json
git add -A && git commit -qm init
