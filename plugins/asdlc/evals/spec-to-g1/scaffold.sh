#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
printf 'const n = process.argv[2] ?? "world";\nconsole.log(`Hello, ${n}!`);\n' > greet.js
git add -A && git commit -qm "greet cli"
