// What the sidebar shows: a tone and a short label per agent and per feature phase.
// Tones map to Paseo's theme colours in the view. "running" is never the success
// colour, so work in progress and finished work cannot be confused.
export type Tone = "muted" | "running" | "success" | "warning" | "danger";

export interface AgentLike {
  status: "initializing" | "idle" | "running" | "error" | "closed";
  requiresAttention: boolean;
  attentionReason: "finished" | "error" | "permission" | null;
  backgroundCount: number;
}

export interface State { tone: Tone; label: string; actionable: boolean }

// Running a turn, or with shells or monitors left running after it.
export function isWorking(a: { status: string; backgroundCount: number }): boolean {
  return a.status === "running" || a.backgroundCount > 0;
}

export function agentState(a: AgentLike): State {
  if (a.requiresAttention && a.attentionReason === "permission") return { tone: "warning", label: "needs approval", actionable: true };
  if (a.status === "error" || a.attentionReason === "error") return { tone: "danger", label: "error", actionable: true };
  if (isWorking(a)) return { tone: "running", label: "working", actionable: false };
  if (a.status === "initializing") return { tone: "muted", label: "starting", actionable: false };
  if (a.requiresAttention && a.attentionReason === "finished") return { tone: "success", label: "finished", actionable: false };
  if (a.status === "closed") return { tone: "muted", label: "closed", actionable: false };
  return { tone: "muted", label: "idle", actionable: false };
}

const PHASES: Record<string, { tone: Tone; label: string }> = {
  grill: { tone: "running", label: "clarifying" },
  spec: { tone: "warning", label: "spec ready" },
  "spec-approved": { tone: "running", label: "spec approved" },
  decompose: { tone: "running", label: "planning" },
  build: { tone: "running", label: "building" },
  verify: { tone: "running", label: "verifying" },
  uat: { tone: "running", label: "acceptance testing" },
  "uat-passed": { tone: "warning", label: "demo ready" },
  delivered: { tone: "success", label: "delivered" },
};

export function phaseBadge(phase: string): { tone: Tone; label: string } {
  return PHASES[phase] ?? { tone: "muted", label: phase };
}

// The status shown beside a project's name. With several features, the one that
// matters most to the human leads (a gate, then work in progress) and the rest count.
const URGENCY: Tone[] = ["danger", "warning", "running", "success", "muted"];

export function projectStatus(features: { name: string; phase: string }[]): { tone: Tone; label: string } | null {
  if (!features.length) return null;
  const badges = features.map((f) => phaseBadge(f.phase));
  const lead = badges.reduce((a, b) => (URGENCY.indexOf(b.tone) < URGENCY.indexOf(a.tone) ? b : a));
  return { tone: lead.tone, label: badges.length > 1 ? `${lead.label} +${badges.length - 1}` : lead.label };
}

export const ROLE_ICON: Record<string, string> = {
  supervisor: "Crown",
  lead: "Workflow",
  peer: "Hammer",
  reviewer: "Eye",
  "uat-verifier": "ShieldCheck",
};
