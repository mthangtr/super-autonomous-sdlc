// The role an agent is created with: the ASDLC_ROLE that `paseo run --env` passed,
// else Supervisor when the chat was started from the asdlc Supervisor profile.
// Any other chat gets no role. The caller validates the name with asRole.
import { SUPERVISOR_MARKER } from "../shared/profile.ts";

export function launchRole(env: Record<string, string> | undefined, systemPrompt: string | undefined): string | null {
  if (env?.ASDLC_ROLE) return env.ASDLC_ROLE;
  return systemPrompt?.includes(SUPERVISOR_MARKER) ? "supervisor" : null;
}
