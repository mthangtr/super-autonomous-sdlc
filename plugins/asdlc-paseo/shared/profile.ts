// The "asdlc Supervisor" Paseo profile. The human picks it in a new chat's model
// picker to start a Supervisor; the marker in its system prompt is how the plugin
// tells that chat apart from an ordinary one.
export const SUPERVISOR_MARKER = "[asdlc:supervisor]";

export interface ProfileLike { id: string; [key: string]: unknown }

export const SUPERVISOR_PROFILE = {
  id: "asdlc-supervisor",
  name: "asdlc Supervisor",
  provider: "claude",
  model: "claude-opus-5-5",
  systemPrompt: `${SUPERVISOR_MARKER} You are the asdlc Supervisor for this repo. If it has no .asdlc/ folder, ask the human before running \`asdlc init\`. Then load the asdlc:supervisor skill before anything else.`,
  notes: "Added by the asdlc Paseo plugin. Pick it in a new chat to start an asdlc Supervisor.",
};

// The profile list with the Supervisor profile added, or null when it is already there.
export function withSupervisorProfile<P extends ProfileLike>(profiles: readonly P[]): Array<P | typeof SUPERVISOR_PROFILE> | null {
  return profiles.some((p) => p.id === SUPERVISOR_PROFILE.id) ? null : [...profiles, SUPERVISOR_PROFILE];
}
