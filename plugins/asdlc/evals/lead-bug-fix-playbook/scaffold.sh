#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p .asdlc src test docs/product/cart docs/handoffs/cart
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"cart":{"phase":"build"}}}' > .asdlc/state.json
printf '# Cart\n\n- AC-cart-1: Given items priced 10 and 20 and no discount, When total runs, Then it returns 30.\n- AC-cart-2: Given items priced 10 and 20 and a 10%% discount code, When total runs, Then it returns 27.\n' > docs/product/cart/spec.md
cat > src/cart.js <<'JS'
export function total(prices, discountPercent = 0) {
  const sum = prices.reduce((a, b) => a + b, 0);
  return sum - discountPercent;
}
JS
cat > test/cart.test.js <<'JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { total } from "../src/cart.js";
test("AC-cart-1", () => assert.equal(total([10, 20]), 30));
JS
echo '{"type":"module","scripts":{"test":"node --test"}}' > package.json
cat > docs/handoffs/cart/epic.brief.json <<'JSON'
{"id":"epic","epic":"cart","feature":"cart","outcome":"AC-cart-2 holds: a discount code takes its percentage off the total; AC-cart-1 still holds","why":"customers using discount codes are charged the wrong amount","mandatory_constraints":["keep the total(prices, discountPercent) signature"],"write_scope":["src/**","test/**"],"acceptance_evidence":"npm test green with a test for AC-cart-2"}
JSON
git add -A && git commit -qm init
