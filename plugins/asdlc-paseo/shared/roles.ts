export const ROLE_KEY = "asdlc.role";
export const ROLES = ["supervisor", "lead", "peer", "reviewer", "uat-verifier"] as const;
export type Role = (typeof ROLES)[number];

export function asRole(value: unknown): Role | null {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value) ? (value as Role) : null;
}

// The asdlc Claude Code skill each role loads first.
export const ROLE_SKILL: Record<Role, string> = {
  supervisor: "asdlc:supervisor",
  lead: "asdlc:lead",
  peer: "asdlc:peer",
  reviewer: "asdlc:protocol",
  "uat-verifier": "asdlc:uat",
};

// An agent's asdlc role: the metadata the create hook stores, else the label
// `paseo run --label asdlc.role=...` sets (Paseo does not pass --env to that hook).
export function roleOf(agent: { metadata?: Readonly<Record<string, unknown>> | null; labels?: Readonly<Record<string, string>> | null }): Role | null {
  return asRole(agent.metadata?.[ROLE_KEY]) ?? asRole(agent.labels?.[ROLE_KEY]);
}
