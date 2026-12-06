// Permission policy for asdlc agents (SPEC.md §8): answer routine requests so the
// pipeline runs unattended, refuse outward or destructive ones, and leave the rest
// to the human in Paseo's permission UI. Scope and record integrity are enforced by
// the asdlc Claude Code hooks, so file edits are allowed here.
import type { Role } from "../shared/roles";

export type Decision = { behavior: "allow" } | { behavior: "deny"; message: string } | null;

export interface PermissionLike {
  name: string;
  kind: string;
  input?: Record<string, unknown>;
}

const FILE_TOOLS = new Set(["Read", "Glob", "Grep", "Skill", "Edit", "Write", "MultiEdit", "NotebookEdit", "TodoWrite", "Agent", "Task"]);

const DENY: Array<[RegExp, string]> = [
  [/\bsudo\b/, "sudo is outside the asdlc policy"],
  [/\brm\s+-[a-z]*r[a-z]*f?\s+(\/|~|\$HOME)(\s|$)/, "recursive delete of a root or home path"],
  [/\bgit\s+push\b/, "pushing is an outward action: the Supervisor asks the human"],
  [/\b(npm|pnpm|yarn)\s+publish\b/, "publishing is an outward action: the Supervisor asks the human"],
  [/\bcurl\b[^|]*\|\s*(ba|z)?sh\b/, "piping a download into a shell"],
  [/\bgit\s+reset\s+--hard\b/, "git reset --hard can destroy another agent's work"],
];

const ALLOW: RegExp[] = [
  /^(\.asdlc\/bin\/)?asdlc(\s|$)/,
  /^git\s+(status|diff|log|show|add|commit|checkout|switch|branch|worktree|rev-parse|merge|stash|restore|ls-files)\b/,
  /^(node|npx|tsx|deno|bun)\s/,
  /^(npm|pnpm|yarn|bun)\s+(test|run|install|ci|exec|x)\b/,
  /^(python3?|pytest|uv|go\s+(test|build|run|vet)|cargo\s+(test|build|check|clippy|run)|make)\b/,
  /^(ls|cat|head|tail|wc|rg|grep|find|mkdir|touch|echo|printf|pwd|which|diff|sort|jq)\b/,
  /^paseo\s+(run|wait|logs|inspect|ls|send|attach)\b/,
];

export function permissionDecision(role: Role | null, req: PermissionLike): Decision {
  if (!role || req.kind !== "tool") return null;
  if (FILE_TOOLS.has(req.name)) return { behavior: "allow" };
  if (req.name !== "Bash") return null;
  const command = typeof req.input?.command === "string" ? req.input.command.trim() : "";
  if (!command) return null;
  for (const [re, message] of DENY) if (re.test(command)) return { behavior: "deny", message: `asdlc policy: ${message}` };
  // Every segment of a compound command must be on the allow list.
  const segments = command.split(/\s*(?:&&|\|\||;|\|)\s*/).filter(Boolean);
  const allowed = segments.every((s) => ALLOW.some((re) => re.test(s.replace(/^(\w+=\S+\s+)+/, ""))));
  return allowed ? { behavior: "allow" } : null;
}
