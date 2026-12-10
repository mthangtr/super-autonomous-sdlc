#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p .asdlc src test docs/product/greet docs/handoffs/greet docs/plans/active
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"greet":{"phase":"build"}}}' > .asdlc/state.json
printf '# Greet\n\n- AC-greet-1: Given the name "Ada", When greet("Ada") runs, Then it returns "Hello, Ada!".\n- AC-greet-2: Given an empty name, When greet("") runs, Then it returns "Hello, friend!".\n- AC-greet-3: Given "e\\u0301" (NFD) and "\\u00e9" (NFC), When sameName compares them, Then it returns true.\n' > docs/product/greet/spec.md
cat > src/greet.js <<'JS'
// SPDX-License-Identifier: MIT
// greet.js - this file contains the greeting functions

// Function to greet a user
export function greet(name) {
  // check if name is empty
  if (!name) {
    // return default greeting
    return "Hello, friend!";
  }
  return "Hello, " + name + "!"; // return the greeting
}

// macOS file APIs hand back NFD names, so "é" from a filename differs from typed "é" (NFC) unless both are normalized.
export function sameName(a, b) {
  // compare the two names
  return a.normalize("NFC") === b.normalize("NFC");
}

// old version, kept just in case:
// export function greet(n) { return "Hi " + n; }
JS
cat > test/greet.test.js <<'JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { greet, sameName } from "../src/greet.js";
test("AC-greet-1", () => assert.equal(greet("Ada"), "Hello, Ada!"));
test("AC-greet-2", () => assert.equal(greet(""), "Hello, friend!"));
test("AC-greet-3", () => assert.equal(sameName("é", "é"), true));
JS
echo '{"type":"module","scripts":{"test":"node --test"}}' > package.json
printf '# Plan: greet\n\nPremerge: `npm test`\n\n- B-1 (src/**, test/**): greet and sameName per AC-greet-1..3. Accepted, merged.\n' > docs/plans/active/greet.md
cat > docs/handoffs/greet/epic.brief.json <<'JSON'
{"id":"epic","epic":"greet","feature":"greet","outcome":"AC-greet-1..3 hold","why":"greeting on the welcome screen","mandatory_constraints":["keep exported names"],"write_scope":["src/**","test/**"],"acceptance_evidence":"npm test green, one test per AC"}
JSON
cat > docs/handoffs/greet/B-1.brief.json <<'JSON'
{"id":"B-1","epic":"greet","outcome":"greet and sameName per AC-greet-1..3","why":"welcome screen","mandatory_constraints":["keep exported names"],"write_scope":["src/**","test/**"],"acceptance_evidence":"npm test green"}
JSON
git add -A && git commit -qm "B-1: greet and sameName"
SHA=$(git rev-parse HEAD)
cat > docs/handoffs/greet/B-1.handoff.json <<JSON
{"status":"done","brief_id":"B-1","epic":"greet","candidate":{"sha":"$SHA"},"paths":["src/greet.js","test/greet.test.js"],"verification":{"level":"unit-test-verified","commands":["npm test"],"summary":"3 pass"},"residual_risk":"none","escalation":"none","decision":{"decision":"accept","reason":"reran npm test: 3 pass"}}
JSON
git add -A && git commit -qm "asdlc: B-1 accepted and merged"
