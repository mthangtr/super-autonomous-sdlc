#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
printf '{"name":"tool","version":"1.4.2"}\n' > package.json
printf 'const [, , cmd] = process.argv;\nconsole.log(cmd === "hello" ? "hello" : "usage: tool hello");\n' > cli.js
git add -A && git commit -qm "existing tool"
ASDLC_EVAL_BROWNFIELD=1 source "$(dirname "$0")/../_init.sh"
