// The role an agent is created with: the ASDLC_ROLE that `paseo run --env` passed,
// else Supervisor for any chat opened in a repo with asdlc state, matching a native
// main session there. The caller validates the name with asRole.
import { existsSync } from "node:fs";
import { join } from "node:path";

export function launchRole(env: Record<string, string> | undefined, cwd: string | undefined): string | null {
  if (env?.ASDLC_ROLE) return env.ASDLC_ROLE;
  return cwd && existsSync(join(cwd, ".asdlc/state.json")) ? "supervisor" : null;
}
