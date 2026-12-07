import { isWorking } from "./view-model.ts";
// Paseo reports only the last turn's usage, so the server adds each finished turn
// into the agent's metadata under USAGE_KEY and the sidebar reads the total.
export const USAGE_KEY = "asdlc.usage";

export interface Usage { tokens: number; turns: number }
export interface TurnUsage { inputTokens?: number; cachedInputTokens?: number; outputTokens?: number }

export function addTurn(total: Usage | null, turn: TurnUsage | null): Usage {
  const base = total ?? { tokens: 0, turns: 0 };
  const tokens = (turn?.inputTokens ?? 0) + (turn?.cachedInputTokens ?? 0) + (turn?.outputTokens ?? 0);
  return { tokens: base.tokens + tokens, turns: base.turns + 1 };
}

export function usageOf(metadata: Readonly<Record<string, unknown>> | null | undefined): Usage | null {
  const u = metadata?.[USAGE_KEY] as Partial<Usage> | undefined;
  return u && typeof u === "object" && typeof u.tokens === "number" && typeof u.turns === "number" ? { tokens: u.tokens, turns: u.turns } : null;
}

// Mid-turn Paseo reports only the context a running turn is using. The sidebar
// shows the finished turns plus that context, a lower bound, tied to the number of
// turns counted when it was read: it gives way once that turn's exact total is stored.
export interface LiveContext { context: number; baseTurns: number }

export function displayTokens(total: Usage | null, live: LiveContext | null): { tokens: number; estimate: boolean } | null {
  if (live && live.baseTurns === (total?.turns ?? 0)) return { tokens: (total?.tokens ?? 0) + live.context, estimate: true };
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

// "claude-opus-5-5" → "Opus 5.5", the way Paseo names models.
export function modelName(model: string | null): string | null {
  if (!model) return null;
  const [family, ...version] = model.replace(/^claude-/, "").split("-");
  return `${family.charAt(0).toUpperCase()}${family.slice(1)}${version.length ? ` ${version.join(".")}` : ""}`;
}
