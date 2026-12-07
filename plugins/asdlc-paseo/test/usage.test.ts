// The sidebar shows how long each agent has run and how many tokens it has used.
// Paseo only reports the last turn's usage, so the plugin keeps the running total.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addTurn, displayTokens, stopLive, modelLine, modelName, elapsed, formatDuration, formatTokens, usageOf } from "../shared/usage.ts";

test("each finished turn adds its input, cached and output tokens to the agent's total", () => {
  const first = addTurn(null, { inputTokens: 10, cachedInputTokens: 1000, outputTokens: 200 });
  assert.equal(first.tokens, 1210);
  assert.equal(first.turns, 1);
  const second = addTurn(first, { inputTokens: 5, outputTokens: 95 });
  assert.deepEqual([second.tokens, second.turns], [1310, 2]);
});

test("a turn with no usage reported still counts as a turn but adds no tokens, so the total never resets", () => {
  const t = addTurn({ tokens: 500, turns: 3 }, null);
  assert.deepEqual([t.tokens, t.turns], [500, 4]);
});

test("a turn that ends without new usage (canceled early) does not count the previous turn's tokens again", () => {
  const usage = { inputTokens: 10, cachedInputTokens: 50_000, outputTokens: 300 };
  const once = addTurn(null, usage);
  const again = addTurn(once, { ...usage });
  assert.deepEqual([again.tokens, again.turns], [50_310, 2]);
});

test("a stored total that is not the expected shape reads as no usage instead of crashing the row", () => {
  assert.equal(usageOf({ "asdlc.usage": "garbage" }), null);
  assert.equal(usageOf({}), null);
  assert.deepEqual(usageOf({ "asdlc.usage": { tokens: 42, turns: 1, last: "x" } }), { tokens: 42, turns: 1, last: "x" });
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

const NOW = 1_000_000;

test("while a turn runs, the total climbs live by the context the turn is using, marked as an estimate", () => {
  const live = { context: 120_000, baseTurns: 4, at: NOW - 60_000 };
  assert.deepEqual(displayTokens({ tokens: 1_000_000, turns: 4 }, live, true, NOW), { tokens: 1_120_000, estimate: true });
  assert.deepEqual(displayTokens(null, { ...live, baseTurns: 0 }, true, NOW), { tokens: 120_000, estimate: true });
});

test("right after the turn ends the estimate holds until that turn's exact total arrives, so the number never dips", () => {
  const live = { context: 120_000, baseTurns: 4, at: NOW - 2_000 };
  assert.deepEqual(displayTokens({ tokens: 1_000_000, turns: 4 }, live, false, NOW), { tokens: 1_120_000, estimate: true }, "total not stored yet");
  assert.deepEqual(displayTokens({ tokens: 1_400_000, turns: 5 }, live, false, NOW), { tokens: 1_400_000, estimate: false }, "exact total arrived");
});

test("the grace period counts from when the agent stopped, not from its last reading, so a long quiet tool call does not make the number dip", () => {
  assert.deepEqual(stopLive({ context: 120_000, baseTurns: 4, at: NOW - 600_000 }, NOW), { context: 120_000, baseTurns: 4, at: NOW });
  assert.equal(stopLive(null, NOW), null);
});

test("an estimate never sticks on a stopped agent whose total never arrives", () => {
  const live = { context: 120_000, baseTurns: 0, at: NOW - 60_000 };
  assert.equal(displayTokens(null, live, false, NOW), null);
  assert.deepEqual(displayTokens({ tokens: 9, turns: 0 }, live, false, NOW), { tokens: 9, estimate: false });
});

test("an estimate reads with a tilde so it is never mistaken for the exact count", () => {
  assert.equal(formatTokens(1_120_000, true), "~1.1M tok");
});

test("model ids read the way Paseo names models", () => {
  assert.equal(modelName("claude-opus-5-5"), "Opus 5.5");
  assert.equal(modelName("claude-sonnet-5-5"), "Sonnet 5.5");
  assert.equal(modelName(null), null);
});

test("an agent's model line names the model and the effort it was started with", () => {
  assert.equal(modelLine("claude-opus-5-5", "high"), "Opus 5.5 · high");
  assert.equal(modelLine("claude-sonnet-5-5", null), "Sonnet 5.5");
  assert.equal(modelLine(null, "low"), "low");
  assert.equal(modelLine(null, null), null);
});
