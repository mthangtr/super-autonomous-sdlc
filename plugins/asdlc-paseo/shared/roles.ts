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
