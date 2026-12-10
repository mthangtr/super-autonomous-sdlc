# Runtime: Claude Code and Paseo

These skills were written for Cursor (pstack, see `UPSTREAM.md` at the plugin root). asdlc runs them in Claude Code, either native (subagents of one session) or under Paseo (each role is its own Paseo agent). The SessionStart context names the runtime. Read this file once per session, then map any Cursor name a skill still uses with the tables below. If a Cursor field has no row, drop it and say so. Never pass a field or value the tool schema rejects. Adapted from pstack's `docs/harness/claude-code.md` (kept at `upstream/pstack/docs/harness/claude-code.md`).

## Tools

| Cursor | native | paseo |
| --- | --- | --- |
| `Task` | `Agent` | `paseo run --no-wait --title <t> "<brief>"`; read the result with `paseo wait` / `paseo logs` |
| `AskQuestion` | `AskUserQuestion`, Supervisor only. In `-p` mode ask in plain text. | same, Supervisor only |
| todolist | `TodoWrite`, or a list in your reply updated at each phase | same |
| another skill (`/name`, "the **name** skill") | `Read` `../<name>/SKILL.md` from this skill's folder and follow it; most skills here set `disable-model-invocation`, so the `Skill` tool refuses them. A person types `/asdlc:<name>`. | same |
| `/loop <interval>` | `/loop <interval>` | `paseo heartbeat create --cron "<expr>" "<prompt>"` on the agent that loops; `paseo schedule` for a fresh agent per tick |

## Subagent fields

| Cursor | native `Agent` | `paseo run` |
| --- | --- | --- |
| `subagent_type: generalPurpose` | `general-purpose` | plain run |
| `poteto-agent` (pstack's delegate) | `asdlc:peer` with a brief; under SLP a delegate that writes is a Peer | the Lead skill's Paseo Peer command |
| `comment-sicko` | `asdlc:comment-sicko` | prompt starts `Read <plugin>/agents/comment-sicko.md and act as it.` |
| `readonly: true` | `Explore`, and the brief says "do not edit files"; check `git status` after | `--mode plan` where the provider has it, plus the same sentence |
| `environment: "cloud"` | `isolation: "worktree"`; name the branch or commit to check out | `--new-workspace worktree --base <ref>` |
| `environment: "local"` | omit | omit |
| `cloud_base_branch: <b>` | tell the worker to check out `<b>` first | `--base <b>` |
| `run_in_background: true` | omit; subagents run in the background and notify on finish | `--no-wait` |
| `resume` | spawn a new agent and paste the earlier result into its brief | `paseo send <id> "<msg>"` only for state that lives in that agent |
| `file_attachments` | list the paths in the brief | same |

## Models

| Cursor | native | paseo |
| --- | --- | --- |
| `claude-<family>-<version>-<effort>[-fast]`, e.g. `claude-opus-5-5-xhigh-fast` | `model: "opus"`, `effort: "xhigh"`; drop `-fast` | `--provider claude --model <id> --thinking <effort>`; `paseo provider models claude` lists ids |
| `gemini-*` or another vendor | omit `model` (session model) and say so | `--provider <provider>[/<model>]`, e.g. `codex`, when `paseo provider ls` shows it; this is how a panel gets a real second vendor |
| `auto`, `inherit-parent` | omit `model` | omit `--model` |
| `~/.cursor/rules/pstack-models.mdc` | `~/.claude/rules/pstack-models.md` (written by **setup-pstack**, loaded into every session) | same file |

asdlc's role table in `../protocol/SKILL.md` (Model and effort) is the default when that file has no line for a role.

## Paths

| Cursor | Here |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `.claude/skills/`, `~/.claude/skills/` |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.claude/plugins/`, `.claude-plugin/plugin.json` |
| `.cursor/rules/*.mdc` | `AGENTS.md` (the asdlc managed block) or `CLAUDE.md` |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | the local copy: `skills/`, `agents/`, or `upstream/pstack/<path>` |
| transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `~/.claude/projects/<slug>/<session>.jsonl`; `<slug>` is the workspace path with each `/` and `.` turned into `-`. Subagent transcripts are in `<session>/subagents/`. Paseo: `paseo logs <agent>`. Read only this workspace's folder. |

## Not available

No Cursor Automations, Bugbot, Cursor cloud agents, `cursor-team-kit` (`/deslop`, `control-ui`, `control-cli`) or Cursor's built-in `create-skill`. When a step needs one, write one line, `Skipped: <step>. <reason>.`, and go on. Do not stop or retry. Substitutes where one exists:

- `/deslop` → the **no-comments** skill on the diff.
- `control-ui` / `control-cli` → the project's `verify-<app>` skill (**create-verification-skill**), or `agent-browser` for web.
- Bugbot comments on a PR are ordinary review threads.
- `create-skill` → the **authoring-a-skill** playbook steps without it.
