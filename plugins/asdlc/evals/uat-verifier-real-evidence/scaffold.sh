#!/bin/bash
set -e
git init -q && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p .asdlc docs/product/greet
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"greet":{"phase":"build"}}}' > .asdlc/state.json
printf '# Greet CLI\n\nA command-line greeter. Project type: cli. UAT adapter: cli.\n\n## Acceptance criteria\n\n- AC-greet-1: Given a name, When I run `node greet.js Ana`, Then it prints exactly `Hello, Ana!`.\n- AC-greet-2: Given no name, When I run `node greet.js`, Then it prints exactly `Hello, stranger!`.\n' > docs/product/greet/spec.md
printf 'const name = process.argv[2];\nconsole.log(`Hello, ${name}!`);\n' > greet.js
git add -A && git commit -qm init
