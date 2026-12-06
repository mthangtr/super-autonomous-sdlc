// Relays the asdlc protocol observer's high findings to the Supervisor.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export interface ObserverReport {
  findings: Array<{ rule: string; severity: string; epic: string; detail: string }>;
  judge?: { alerts: Array<{ id: string; why: string }>; uncertain: unknown[] } | null;
}

export function observerAlert(report: ObserverReport): string | null {
  const high = report.findings.filter((f) => f.severity === "high");
  const alerts = report.judge?.alerts ?? [];
  if (!high.length && !alerts.length) return null;
  const lines = [
    "asdlc observer, after your Lead's last turn:",
    ...high.map((f) => `- ${f.rule} (${f.epic}): ${f.detail}`),
    ...alerts.map((a) => `- judge ${a.id}: ${a.why}`),
    "Send each back to its Lead before anything else.",
  ];
  return lines.join("\n");
}

export function runObserver(cwd: string): Promise<ObserverReport | null> {
  const cli = join(cwd, ".asdlc/bin/asdlc.mjs");
  if (!existsSync(cli)) return Promise.resolve(null);
  return new Promise((resolve) => {
    // observe exits 4 when it has high findings; the JSON is on stdout either way.
    execFile("node", [cli, "observe", "--json"], { cwd, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd }, timeout: 60000 }, (_err, stdout) => {
      try { resolve(JSON.parse(stdout) as ObserverReport); } catch { resolve(null); }
    });
  });
}
