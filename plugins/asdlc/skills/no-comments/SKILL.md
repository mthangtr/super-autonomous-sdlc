---
name: no-comments
description: Use when an asdlc Lead verifies an integrated epic, or anyone asks to strip comments, narration or dead code from a diff - spawns the comment-sicko agent, checks its deletions, and turns its MUST KILL flags into follow-up work.
---

# No comments

Comments an agent writes mostly narrate what the code already says, and they rot. This pass deletes them and turns the ones that explain our own surprises into reshape work.

## Scope

The caller's files or diff. In the Lead pipeline: the epic's integrated diff against the commit the epic started from.

## Steps

1. **Spawn the reviewer.** Agent tool, `subagent_type: "asdlc:comment-sicko"`, prompt: the scope (file list or `git diff <base>..HEAD`). Do not restate its rules.
2. **Check its deletions** with `git diff`. Restore any deletion that matches its keep list (license header, a vendor or platform gotcha that is still true, a public API doc comment, an issue link for a constraint code cannot express). Revert any edit to application code it made. A kept comment survives only with the keep-list clause that protects it. If its report is wrong twice, stop and report the pass as failed.
3. **Re-run the premerge command.** Deleting comments must not change behaviour; a red run means a deletion took code with it. Fix that before going on.
4. **Commit** the deletions as one commit: `<epic>: remove narrating comments`.
5. **Route MUST KILL flags.** Each flag names a symbol whose behaviour needs prose to be understood. A trivial one inside your scope (rename, drop a dead parameter) you fix in the same commit. One that needs a shape becomes a follow-up brief to a Peer. Constraint comments ("do not remove", "talk to X first") become a proposed check, a test, type or lint, never a restored comment.
6. **Report:** deletions, kept comments and their clause, MUST KILL flags and where each went, the premerge result.
