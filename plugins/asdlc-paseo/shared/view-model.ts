// What the sidebar shows: a tone and a short label per agent and per feature phase.
// Tones map to Paseo's theme colours in the view.
export type Tone = "muted" | "info" | "success" | "warning" | "danger";

export interface AgentLike {
  status: "initializing" | "idle" | "running" | "error" | "closed";
  requiresAttention: boolean;
  attentionReason: "finished" | "error" | "permission" | null;
}

export function agentState(a: AgentLike): { tone: Tone; label: string } {
  if (a.requiresAttention && a.attentionReason === "permission") return { tone: "warning", label: "needs approval" };
  if (a.status === "error" || a.attentionReason === "error") return { tone: "danger", label: "error" };
  if (a.status === "running") return { tone: "info", label: "working" };
  if (a.status === "initializing") return { tone: "muted", label: "starting" };
  if (a.requiresAttention && a.attentionReason === "finished") return { tone: "success", label: "finished" };
  if (a.status === "closed") return { tone: "muted", label: "closed" };
  return { tone: "muted", label: "idle" };
}

const PHASES: Record<string, { tone: Tone; label: string }> = {
  grill: { tone: "info", label: "interview" },
  spec: { tone: "warning", label: "G1 · approve spec" },
  "spec-approved": { tone: "info", label: "spec approved" },
  decompose: { tone: "info", label: "planning" },
  build: { tone: "info", label: "building" },
  verify: { tone: "info", label: "verifying" },
  uat: { tone: "info", label: "UAT" },
  "uat-passed": { tone: "warning", label: "G2 · review demo" },
  delivered: { tone: "success", label: "delivered" },
};

export function phaseBadge(phase: string): { tone: Tone; label: string } {
  return PHASES[phase] ?? { tone: "muted", label: phase };
}

export const ROLE_ICON: Record<string, string> = {
  supervisor: "Crown",
  lead: "Workflow",
  peer: "Hammer",
  reviewer: "Eye",
  "uat-verifier": "ShieldCheck",
};
