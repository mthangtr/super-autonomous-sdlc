// The role an agent is created with: the ASDLC_ROLE that `paseo run --env` passed,
// else Supervisor when the chat was started from the asdlc Supervisor profile.
// Any other chat gets no role. The caller validates the name with asRole.
import { SUPERVISOR_MARKER } from "../shared/profile.ts";

export function launchRole(env: Record<string, string> | undefined, systemPrompt: string | undefined): string | null {
  if (env?.ASDLC_ROLE) return env.ASDLC_ROLE;
  return systemPrompt?.includes(SUPERVISOR_MARKER) ? "supervisor" : null;
}

// asdlc agents run unattended, so they start in Auto mode unless the human chose a
// mode other than the default "Always Ask".
export function launchMode(role: string | null, modeId: string | undefined): string | undefined {
  if (!role) return modeId;
  return !modeId || modeId === "default" ? "auto" : modeId;
}
