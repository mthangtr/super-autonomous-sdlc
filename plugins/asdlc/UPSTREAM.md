# Upstream forks

asdlc is a full fork of two MIT projects. Both were copied whole at the commits below; from then on the copies are ours and change here, not upstream. To take a later upstream change, diff the upstream repo between the recorded commit and its new head and apply what we want by hand, then update this table.

| Upstream | Repository | Commit | Copied on |
|---|---|---|---|
| pstack 0.15.51 (Lauren Tan) | https://github.com/cursor/plugins, path `pstack/` (the Cursor original, not the generated `harness/pstack/claude-code`) | `688d288e21005376939854000797bc10a8930d48` | 2026-12-10 |
| repository-harness 0.1.10 (Hoang Nguyen) | https://github.com/hoangnb24/repository-harness | `485fd4062be1c71b27c1c9e5585ac4cd2faa7e06` | 2026-12-10 |

## Where each part went

| Upstream path | Here |
|---|---|
| pstack `skills/*` | `skills/*` |
| pstack `agents/*` | `agents/*` |
| pstack `README.md`, `LICENSE`, `plugin.json`, `.cursor-plugin/`, `.gitignore`, `docs/`, `assets/`, `automations/` | `upstream/pstack/` |
| repository-harness `.agents/skills/*` | `skills/*` |
| repository-harness everything else | `upstream/repository-harness/` |

asdlc's own copies of `architect`, `benchmark-checklist`, `blast-radius`, `correct`, `create-verification-skill`, `maintain-verification-skill`, `how`, `no-comments`, `tdd`, `typescript-best-practices`, `unslop`, `why`, `principles/` and `agents/comment-sicko.md` were older, edited pstack copies; they were replaced by the pstack originals above.

The copy was checked file by file: every upstream file has the same sha256 at its new path in the fork commit. Later commits record what we changed and why.
