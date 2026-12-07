// The sidebar shows how long each agent has run and how many tokens it has used.
// Paseo only reports the last turn's usage, so the plugin keeps the running total.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addTurn, displayTokens, modelName, elapsed, formatDuration, formatTokens, usageOf } from "../shared/usage.ts";

test("each finished turn adds its input, cached and output tokens to the agent's total", () => {
  const first = addTurn(null, { inputTokens: 10, cachedInputTokens: 1000, outputTokens: 200 });
  assert.deepEqual(first, { tokens: 1210, turns: 1 });
  assert.deepEqual(addTurn(first, { inputTokens: 5, outputTokens: 95 }), { tokens: 1310, turns: 2 });
});

test("a turn with no usage reported still counts as a turn but adds no tokens, so the total never resets and a live estimate never sticks", () => {
  assert.deepEqual(addTurn({ tokens: 500, turns: 3 }, null), { tokens: 500, turns: 4 });
});

test("a stored total that is not the expected shape reads as no usage instead of crashing the row", () => {
  assert.equal(usageOf({ "asdlc.usage": "garbage" }), null);
  assert.equal(usageOf({}), null);
  assert.deepEqual(usageOf({ "asdlc.usage": { tokens: 42, turns: 1 } }), { tokens: 42, turns: 1 });
});

test("token counts read the way people say them", () => {
  assert.equal(formatTokens(950), "950 tok");
  assert.equal(formatTokens(12_400), "12k tok");
  assert.equal(formatTokens(1_250_000), "1.3M tok");
});

test("durations are short: seconds, minutes, then hours with minutes", () => {
  assert.equal(formatDuration(42_000), "42s");
  assert.equal(formatDuration(12 * 60_000 + 5_000), "12m");
  assert.equal(formatDuration(2 * 3_600_000 + 7 * 60_000), "2h 7m");
});

test("a running agent's clock keeps going; a stopped one freezes at its last activity", () => {
  const created = "2026-12-07T10:00:00Z";
  const last = "2026-12-07T10:20:00Z";
  const now = Date.parse("2026-12-07T11:00:00Z");
  assert.equal(elapsed({ status: "running", createdAt: created, lastActivityAt: last, backgroundCount: 0 }, now), 60 * 60_000);
  assert.equal(elapsed({ status: "idle", createdAt: created, lastActivityAt: last, backgroundCount: 2 }, now), 60 * 60_000);
  assert.equal(elapsed({ status: "idle", createdAt: created, lastActivityAt: last, backgroundCount: 0 }, now), 20 * 60_000);
});

test("while a turn runs, the total climbs live by the context the turn is using, marked as an estimate", () => {
  assert.deepEqual(displayTokens({ tokens: 1_000_000, turns: 4 }, { context: 120_000, baseTurns: 4 }), { tokens: 1_120_000, estimate: true });
  assert.deepEqual(displayTokens(null, { context: 80_000, baseTurns: 0 }), { tokens: 80_000, estimate: true });
});

test("the estimate stays until that turn's exact total arrives, so the number never dips at turn end", () => {
  const live = { context: 120_000, baseTurns: 4 };
  assert.deepEqual(displayTokens({ tokens: 1_000_000, turns: 4 }, live), { tokens: 1_120_000, estimate: true }, "turn ended, total not stored yet");
  assert.deepEqual(displayTokens({ tokens: 1_400_000, turns: 5 }, live), { tokens: 1_400_000, estimate: false }, "exact total arrived");
  assert.equal(displayTokens(null, null), null);
});

test("an estimate reads with a tilde so it is never mistaken for the exact count", () => {
  assert.equal(formatTokens(1_120_000, true), "~1.1M tok");
});

test("model ids read the way Paseo names models", () => {
  assert.equal(modelName("claude-opus-5-5"), "Opus 5.5");
  assert.equal(modelName("claude-sonnet-5-5"), "Sonnet 5.5");
  assert.equal(modelName(null), null);
});
