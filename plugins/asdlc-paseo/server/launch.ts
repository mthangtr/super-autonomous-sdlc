// asdlc agents run unattended, so they start in Auto mode unless the human chose a
// mode other than the default "Always Ask".
export function launchMode(role: string | null, modeId: string | undefined): string | undefined {
  if (!role) return modeId;
  return !modeId || modeId === "default" ? "auto" : modeId;
}
