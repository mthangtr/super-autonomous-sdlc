import { isWorking } from "./view-model.ts";
// Paseo reports only the last turn's usage, so the server adds each finished turn
// into the agent's metadata under USAGE_KEY and the sidebar reads the total.
export const USAGE_KEY = "asdlc.usage";

// `last` fingerprints the usage already counted: Paseo keeps the previous turn's
// usage when a turn ends without reporting any (canceled early), and that must not
// be added twice.
export interface Usage { tokens: number; turns: number; last?: string }
export interface TurnUsage { inputTokens?: number; cachedInputTokens?: number; outputTokens?: number }

export function addTurn(total: Usage | null, turn: TurnUsage | null): Usage {
  const base = total ?? { tokens: 0, turns: 0 };
  const counted = { inputTokens: turn?.inputTokens ?? 0, cachedInputTokens: turn?.cachedInputTokens ?? 0, outputTokens: turn?.outputTokens ?? 0 };
  const key = JSON.stringify(counted);
  const tokens = key === base.last ? 0 : counted.inputTokens + counted.cachedInputTokens + counted.outputTokens;
  return { tokens: base.tokens + tokens, turns: base.turns + 1, last: tokens ? key : base.last };
}

export function usageOf(metadata: Readonly<Record<string, unknown>> | null | undefined): Usage | null {
  const u = metadata?.[USAGE_KEY] as Partial<Usage> | undefined;
  if (!u || typeof u !== "object" || typeof u.tokens !== "number" || typeof u.turns !== "number") return null;
  return typeof u.last === "string" ? { tokens: u.tokens, turns: u.turns, last: u.last } : { tokens: u.tokens, turns: u.turns };
}

// Mid-turn Paseo reports only the context a running turn is using. The sidebar shows
// the finished turns plus that context, a lower bound. A reading is tagged with the
// turns counted when it was taken and when it was taken: it gives way to the exact
// total once that turn's total is stored, and on a stopped agent it expires after
// LIVE_GRACE_MS so it can never stick if the total never comes.
export interface LiveContext { context: number; baseTurns: number; at: number }
export const LIVE_GRACE_MS = 15_000;

// Restarts the grace period when the agent stops: the last reading may be minutes old
// if the turn ended on a long, quiet tool call.
export function stopLive(live: LiveContext | null, now: number): LiveContext | null {
  return live && { ...live, at: now };
}

export function displayTokens(total: Usage | null, live: LiveContext | null, running: boolean, now: number): { tokens: number; estimate: boolean } | null {
  const fresh = live && live.baseTurns === (total?.turns ?? 0) && (running || now - live.at < LIVE_GRACE_MS);
  if (fresh) return { tokens: (total?.tokens ?? 0) + live.context, estimate: true };
  return total ? { tokens: total.tokens, estimate: false } : null;
}

export function formatTokens(n: number, estimate = false): string {
  const mark = estimate ? "~" : "";
  if (n < 1000) return `${mark}${n} tok`;
  if (n < 1_000_000) return `${mark}${Math.round(n / 1000)}k tok`;
  return `${mark}${(n / 1_000_000).toFixed(1)}M tok`;
}

export function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

// A working agent is still on the clock; a stopped one froze at its last activity.
export function elapsed(a: { status: string; createdAt: string; lastActivityAt: string; backgroundCount: number }, now: number): number {
  return Math.max(0, (isWorking(a) ? now : Date.parse(a.lastActivityAt)) - Date.parse(a.createdAt));
}

// The model and the effort (thinking option) an agent runs with: "Opus 5.5 · high".
export function modelLine(model: string | null, effort: string | null): string | null {
  return [modelName(model), effort].filter(Boolean).join(" · ") || null;
}

// "claude-opus-5-5" → "Opus 5.5", the way Paseo names models.
export function modelName(model: string | null): string | null {
  if (!model) return null;
  const [family, ...version] = model.replace(/^claude-/, "").split("-");
  return `${family.charAt(0).toUpperCase()}${family.slice(1)}${version.length ? ` ${version.join(".")}` : ""}`;
}
