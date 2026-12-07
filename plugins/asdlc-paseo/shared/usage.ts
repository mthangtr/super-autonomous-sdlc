// Paseo reports only the last turn's usage, so the server adds each finished turn
// into the agent's metadata under USAGE_KEY and the sidebar reads the total.
export const USAGE_KEY = "asdlc.usage";

export interface Usage { tokens: number; turns: number }
export interface TurnUsage { inputTokens?: number; cachedInputTokens?: number; outputTokens?: number }

export function addTurn(total: Usage | null, turn: TurnUsage | null): Usage {
  const base = total ?? { tokens: 0, turns: 0 };
  if (!turn) return base;
  const tokens = (turn.inputTokens ?? 0) + (turn.cachedInputTokens ?? 0) + (turn.outputTokens ?? 0);
  return { tokens: base.tokens + tokens, turns: base.turns + 1 };
}

export function usageOf(metadata: Readonly<Record<string, unknown>> | null | undefined): Usage | null {
  const u = metadata?.[USAGE_KEY] as Partial<Usage> | undefined;
  return u && typeof u === "object" && typeof u.tokens === "number" && typeof u.turns === "number" ? { tokens: u.tokens, turns: u.turns } : null;
}

// Mid-turn Paseo reports only the context the turn is using, so a running agent shows
// its finished turns plus that context: a lower bound, replaced by the exact total
// when the turn ends.
export function displayTokens(total: Usage | null, liveContext: number | null, running: boolean): { tokens: number; estimate: boolean } | null {
  if (running && liveContext !== null) return { tokens: (total?.tokens ?? 0) + liveContext, estimate: true };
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

// A working agent (running, or with background work left) is still on the clock.
export function elapsed(a: { status: string; createdAt: string; lastActivityAt: string; backgroundCount: number }, now: number): number {
  const working = a.status === "running" || a.backgroundCount > 0;
  return Math.max(0, (working ? now : Date.parse(a.lastActivityAt)) - Date.parse(a.createdAt));
}
