// The server hooks are where an agent gets its role and its token total. These run
// the real hooks against a fake Paseo, so a role that never reaches the turn hooks or
// a lost usage write fails here instead of silently in the app.
import { test } from "node:test";
import assert from "node:assert/strict";
import contribute from "../index.server.ts";

type Hook = (payload: any, ctx: any) => Promise<any>;

function fakePaseo() {
  const agents = new Map<string, { metadata: Record<string, unknown>; lastUsage: unknown; failRefreshes?: number; refreshNull?: boolean }>();
  const paseo = {
    config: { get: async () => ({ config: { agentProfiles: [{ id: "asdlc-supervisor" }] } }), patch: async () => {} },
    agents: {
      // Like Paseo's handle: reads null until refresh() takes a snapshot of the agent.
      ref(id: string) {
        const a = agents.get(id)!;
        let snap: { metadata: Record<string, unknown>; lastUsage: unknown } | null = null;
        return {
          get metadata() { return snap?.metadata ?? null; },
          get lastUsage() { return snap?.lastUsage ?? null; },
          refresh: async () => {
            if (a.failRefreshes) { a.failRefreshes--; throw new Error("refresh failed"); }
            if (a.refreshNull) return null;
            snap = { metadata: a.metadata, lastUsage: a.lastUsage };
            await new Promise((r) => setTimeout(r, 5));
            return { agent: {} };
          },
          setMetadata: async (patch: Record<string, unknown>) => { await new Promise((r) => setTimeout(r, 5)); a.metadata = { ...a.metadata, ...patch }; },
        };
      },
    },
  };
  return { paseo, agents };
}

function load() {
  const hooks = new Map<string, Hook[]>();
  contribute({
    addHook: (name: string, fn: Hook) => hooks.set(name, [...(hooks.get(name) ?? []), fn]),
    handle: () => {},
    notifications: { send: async () => {} },
  } as any);
  return (name: string) => hooks.get(name)!;
}

const openRequest = (over: Record<string, unknown>) => ({
  agentId: "a1", purpose: "interactive", metadata: {}, labels: {}, env: {}, appendSystemPrompt: [], ...over,
});

// Paseo refuses an open.before result that changes anything else, and then no agent
// can be created at all (its type allows metadata; the runtime does not).
const OPEN_MAY_CHANGE = ["env", "tools", "mcpServers", "appendSystemPrompt", "wrap"];
function assertOpenResultAccepted(request: Record<string, unknown>, result: Record<string, unknown> | undefined) {
  if (!result) return;
  for (const key of new Set([...Object.keys(request), ...Object.keys(result)])) {
    if (!OPEN_MAY_CHANGE.includes(key)) assert.deepEqual(result[key], request[key], `open.before changed ${key}`);
  }
}

test("an agent run with only the asdlc.role label gets its role stored, without a result Paseo refuses", async () => {
  const [open] = load()("agent.open.before");
  const { paseo, agents } = fakePaseo();
  for (const [purpose, role] of [["interactive", "peer"], ["history", "lead"]]) {
    agents.set("a1", { metadata: {}, lastUsage: null });
    const request = openRequest({ purpose, labels: { "asdlc.role": role } });
    const result = await open({ request }, { paseo });
    assertOpenResultAccepted(request, result);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(agents.get("a1")!.metadata["asdlc.role"], role, `stored when the session opens for ${purpose}`);
    if (purpose === "interactive") assert.equal(result.env.ASDLC_ROLE, role);
  }
});

test("an ordinary chat is left untouched", async () => {
  const [open] = load()("agent.open.before");
  assert.equal(await open({ request: openRequest({}) }, { paseo: fakePaseo().paseo }), undefined);
});

test("an agent run with --env ASDLC_ROLE is created with its role stored and in Auto mode", async () => {
  const [create] = load()("agent.create.before");
  const result = await create({ request: { config: { modeId: "default" }, env: { ASDLC_ROLE: "lead" }, metadata: {}, workspaceId: null } }, { paseo: fakePaseo().paseo });
  assert.equal(result.metadata["asdlc.role"], "lead");
  assert.equal(result.config.modeId, "auto");
});

test("two turns of one agent ending close together each add their own tokens to the total", async () => {
  const [usage] = load()("agent.turn.after");
  const { paseo, agents } = fakePaseo();
  const agent = { id: "a1", metadata: { "asdlc.role": "peer" } };
  agents.set("a1", { metadata: { "asdlc.role": "peer" }, lastUsage: { inputTokens: 100 } });
  const first = usage({ agent, outcome: { kind: "completed" } }, { paseo });
  agents.get("a1")!.lastUsage = { inputTokens: 7 };
  const second = usage({ agent, outcome: { kind: "canceled", reason: "x" } }, { paseo });
  await Promise.all([first, second]);
  const total = agents.get("a1")!.metadata["asdlc.usage"] as { tokens: number; turns: number };
  assert.deepEqual([total.tokens, total.turns], [107, 2]);
});

test("a turn whose usage cannot be read writes nothing rather than a wrong or stale total", async () => {
  const [usage] = load()("agent.turn.after");
  const stored = { tokens: 500, turns: 3 };
  for (const failure of [{ failRefreshes: 1 }, { refreshNull: true }]) {
    const { paseo, agents } = fakePaseo();
    agents.set("a1", { metadata: { "asdlc.role": "peer", "asdlc.usage": stored }, lastUsage: { inputTokens: 1 }, ...failure });
    await usage({ agent: { id: "a1", metadata: { "asdlc.role": "peer" } }, outcome: { kind: "completed" } }, { paseo });
    assert.deepEqual(agents.get("a1")!.metadata["asdlc.usage"], stored, JSON.stringify(failure));
  }
});

test("a turn canceled before reporting usage counts as a turn without re-adding the previous turn's tokens", async () => {
  const [usage] = load()("agent.turn.after");
  const { paseo, agents } = fakePaseo();
  const agent = { id: "a1", metadata: { "asdlc.role": "peer" } };
  agents.set("a1", { metadata: { "asdlc.role": "peer" }, lastUsage: { inputTokens: 100, cachedInputTokens: 900 } });
  await usage({ agent, outcome: { kind: "completed" } }, { paseo });
  await usage({ agent, outcome: { kind: "canceled", reason: "x" } }, { paseo });
  const total = agents.get("a1")!.metadata["asdlc.usage"] as { tokens: number; turns: number };
  assert.deepEqual([total.tokens, total.turns], [1000, 2]);
});

test("an agent with no asdlc role gets no usage written", async () => {
  const [usage] = load()("agent.turn.after");
  const { paseo, agents } = fakePaseo();
  agents.set("a2", { metadata: {}, lastUsage: { inputTokens: 100 } });
  await usage({ agent: { id: "a2", metadata: {} }, outcome: { kind: "completed" } }, { paseo });
  assert.equal(agents.get("a2")!.metadata["asdlc.usage"], undefined);
});
