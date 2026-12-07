import { SUPERVISOR_MARKER } from "./profile.ts";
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

// The one place an agent's asdlc role is decided. In order: the role stored in its
// metadata; the asdlc.role label; the ASDLC_ROLE that `paseo run --env` passes;
// Supervisor when the chat was started from the asdlc Supervisor profile. Server
// hooks pass what their payload carries (turn and permission hooks see metadata
// only), which is why the create and open hooks store the role in metadata.
export function roleOf(src: {
  metadata?: Readonly<Record<string, unknown>> | null;
  labels?: Readonly<Record<string, string>> | null;
  env?: Readonly<Record<string, string>> | null;
  systemPrompt?: string | null;
}): Role | null {
  return asRole(src.metadata?.[ROLE_KEY]) ?? asRole(src.labels?.[ROLE_KEY]) ?? asRole(src.env?.ASDLC_ROLE)
    ?? (src.systemPrompt?.includes(SUPERVISOR_MARKER) ? "supervisor" : null);
}
