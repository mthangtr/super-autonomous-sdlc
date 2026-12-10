#!/bin/bash
# Sourced by every scaffold right after `git init`: gives the eval repo exactly what
# `asdlc init` gives a real one (AGENTS block, docs record, .gitignore, state).
set -e
ASDLC_PLUGIN="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CLAUDE_PROJECT_DIR="$PWD" node "$ASDLC_PLUGIN/bin/asdlc.mjs" init >/dev/null
# Cases are about one behaviour each; onboarding is its own case
# (brownfield-onboards-first sets ASDLC_EVAL_BROWNFIELD=1 to keep it on).
[ "${ASDLC_EVAL_BROWNFIELD:-}" = 1 ] || CLAUDE_PROJECT_DIR="$PWD" ASDLC_ROLE=supervisor node "$ASDLC_PLUGIN/bin/asdlc.mjs" onboard mark >/dev/null
