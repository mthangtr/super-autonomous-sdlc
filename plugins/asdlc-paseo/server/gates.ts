// Reads the repo's asdlc state and names the human gates that are waiting.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export interface PendingGate {
  key: string;
  feature: string;
  gate: "G1" | "G2";
  title: string;
  body: string;
}

export function pendingGates(state: unknown): PendingGate[] {
  const features = (state as { features?: Record<string, { phase?: string }> })?.features ?? {};
  const out: PendingGate[] = [];
  for (const [feature, s] of Object.entries(features)) {
    if (s?.phase === "spec") {
      out.push({ key: `${feature}:G1`, feature, gate: "G1", title: `G1: review the ${feature} spec`, body: `docs/product/${feature}/spec.md is ready. Approve it or ask for changes in the Supervisor chat.` });
    }
    if (s?.phase === "uat-passed") {
      out.push({ key: `${feature}:G2`, feature, gate: "G2", title: `G2: ${feature} UAT demo is ready`, body: "Every acceptance criterion is VERIFIED. Review the demo and accept or reject it in the Supervisor chat." });
    }
  }
  return out;
}

export async function readState(cwd: string): Promise<unknown | null> {
  try {
    return JSON.parse(await readFile(join(cwd, ".asdlc/state.json"), "utf8"));
  } catch {
    return null;
  }
}
