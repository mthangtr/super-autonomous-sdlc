# Fix the flow, restore 17 skills behind triggers, prove the pipeline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make one asdlc feature run end to end without wedges or bypasses, put the 17 restored skills on checkable triggers, and back the pipeline with a TLC-checked TLA+ model, a model-based randomized test, a bounded reviewer loop and core evals.

**Architecture:** Fixes go into the existing record core (`lib/core.mjs`, `bin/asdlc.mjs`). Triggers whose facts live in the record are computed by a new `lib/triggers.mjs` and printed by the SessionStart hook and `asdlc triggers`; judgment triggers are one line in the role skill pointing at a single table in `skills/protocol/SKILL.md`. A TLA+ spec in `verify/pipeline/` models the same transitions; `test/model.test.mjs` replays random event sequences against both a JS mirror of that model and the real CLI.

**Tech Stack:** Node ≥22.5 (`node:test`, no new npm deps), git, TLA+ / TLC (`tla2tools.jar` on `/opt/homebrew/opt/openjdk@21/bin/java`), `claude plugin eval`.

**Spec:** `docs/superpowers/specs/2026-12-10-skill-triggers-design.md` (approved 2026-12-10; `setup-pstack` stays deleted).

## Global Constraints

- Native Claude Code only. No Paseo, no Cursor names (`Task`, `generalPurpose`, `/deslop`, cloud agents, `.cursor`).
- No upstream names anywhere in the plugin: `pstack`, `poteto`, `repository-harness`, `harness` as a product name, `Lauren Tan`, `hoangnb24`. Generic "test harness" is fine.
- Renames: `poteto-help` → `asdlc-help`; `improve-harness` → `improve-workflow`; template `harness-improvement.md` → `workflow-improvement.md`.
- Every skill description starts with "Use when" and says only when to use it.
- One source of truth per rule: trigger table in `skills/protocol/SKILL.md`; models in its Model and effort table; write scopes in `ROLE_SCOPES` (`lib/core.mjs`).
- Commit messages follow AGENTS-block rules: outcome subject ≤72 chars, body with why / decisions / verified, `Co-Authored-By` trailer.
- Suite command: `cd plugins/asdlc && node --test test/*.test.mjs` (baseline 85/85).

## Review Focus

1. A feature rejected at G2 while another feature is mid-build: no agent of the other feature is blocked (test in Task 1).
2. A Peer retrying a rejected brief: its stop is blocked until it submits; the first rejection stays readable by `learn collect` (Task 2).
3. A Peer that writes outside scope through Bash: `handoff submit` refuses (Task 3).
4. A small request with no trigger condition true: no restored skill runs (`asdlc triggers` prints nothing; eval in Task 11).
5. A brownfield repo already onboarded: onboard is not proposed again (Task 9).

---

## Phase A — fix the flow (design §"Việc phải làm trước")

### Task 1: Phases can go back; G1 and human time are recorded

**Files:** Modify `lib/core.mjs:20` (`PHASES`), `bin/asdlc.mjs` (`phase`, `accept`); Test `test/cli.test.mjs`.

**Interfaces:** Produces `PHASES = ["grill","spec","spec-approved","build","uat-passed","delivered"]`; `state.features[f].g1_sha: string`, `state.features[f].human_at: ISO string`.

- [ ] **Step 1: Write failing tests**
  - `test("G2 reject sends the feature back to build and frees every stop gate")`: init; spec with AC-a-1; commit code; uat-verifier records VERIFIED; `phase set a uat-passed`; `accept a --decision reject --note "x"` → `state.features.a.phase === "build"`; commit new code; `hook stop` as a Peer of another epic → stdout `""`.
  - `test("spec-approved records the G1 commit and the human's time")`: `phase set a spec-approved` → `g1_sha === git rev-parse HEAD` (code SHA), `human_at` parses as a date; `accept` (either decision) updates `human_at`.
  - `test("unused phases are rejected")`: `phase set a verify` exits 1.
- [ ] **Step 2: Run** `node --test --test-name-pattern 'G2 reject|spec-approved records|unused phases' test/cli.test.mjs` → FAIL.
- [ ] **Step 3: Implement.** Shrink `PHASES`. In `phase set spec-approved` store `g1_sha: core.codeSha(dir)`, `human_at`. In `accept`: always store `human_at`; on `reject` also set `phase: "build"` and commit `state.json` with the acceptance file in one `commitRecord` call.
- [ ] **Step 4: Run** full suite → all pass.
- [ ] **Step 5: Commit** "G2 reject reopens the feature instead of wedging every stop".

### Task 2: A retry is a new brief id; a decided handoff is never overwritten

**Files:** Modify `bin/asdlc.mjs` (`brief`, `handoff submit`); Test `test/consistency.test.mjs`.

**Interfaces:** Produces CLI `asdlc brief retry <epic> <brief-id>` (Lead only; add to `PRIVILEGED` with roles `["lead"]`) → prints new id `<brief-id>r<n>` (n = 2, 3, …), writes `<new>.brief.json` = old brief + `{ id: new, retry_of: old }`, commits it.

- [ ] **Step 1: Failing tests**
  - `test("submitting over a decided handoff is refused")`: decided B-1 handoff exists → `handoff submit` for B-1 exits 1, stderr matches `/brief retry/`; file unchanged (`decision.reason` intact).
  - `test("brief retry opens a new brief the stop gate tracks")`: `brief retry auth B-1` prints `B-1r2`; `openBriefs(d,"auth")` includes `B-1r2` with state `no handoff yet`; Lead stop blocks; a second retry prints `B-1r3`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** in `bin/asdlc.mjs`; refuse in submit when existing file has `decision`.
- [ ] **Step 4: Run** suite → pass.
- [ ] **Step 5: Commit** "Each retry is its own brief, so gates and lessons see it".

### Task 3: Scope holds whatever tool wrote the file

**Files:** Modify `lib/core.mjs` (`checkCandidate`, `ROLE_SCOPES`, `bashDecision` regex at `:437`), `bin/asdlc.mjs` (`brief write` stores `base_sha`), `agents/comment-sicko.md`, `skills/no-comments/SKILL.md`, `skills/supervisor/SKILL.md` (step 4); Test `test/core.test.mjs`, `test/bash-guard.test.mjs`.

**Interfaces:** `checkCandidate(work, h, brief)` now also throws when `git diff --name-only <brief.base_sha> <h.candidate.sha>` contains a path outside `brief.write_scope` (use `matchesGlob`). `brief write` sets `base_sha = git rev-parse HEAD` if absent.

- [ ] **Step 1: Failing tests**
  - `test("handoff submit refuses a commit that touched files outside the brief")`: Peer commits `src/auth/a.js` and `src/billing/b.js` (written with `echo` via shell) → submit exits 1, stderr names `src/billing/b.js`.
  - `test("a heredoc that mentions docs/uat is not a record write")`: `bashDecision` for `cat > .asdlc/tmp/b.json <<'J'\n{"outcome":"see docs/uat/x"}\nJ` → allow.
  - `test("comment-sicko writes nothing; the Lead applies its report")` stays as today (already asserts no writes).
- [ ] **Step 2: Run** → first two FAIL.
- [ ] **Step 3: Implement.** Regex span `[^|;&\n]*`. comment-sicko.md: report-only (list deletions with file:line, never edit); no-comments step: the Lead applies the report and commits; drop "wait for interactive approval". Supervisor step 4: when an epic needs a verify skill or a project skill, add `.claude/skills/**` to its `write_scope`.
- [ ] **Step 4: Run** suite → pass.
- [ ] **Step 5: Commit** "Write scope is checked at submit, not only on Edit/Write".

### Task 4: Lead can escalate mid-run through the record

**Files:** Modify `bin/asdlc.mjs` (new `escalate`), `lib/observe.mjs`, `skills/lead/SKILL.md`, `skills/supervisor/SKILL.md` (step 5), `lib/core.mjs` stop message (drop "submit a handoff" for Leads, drop `submit_handoff`); Test `test/cli.test.mjs`, `test/observe.test.mjs`.

**Interfaces:** `asdlc escalate <epic> --kind REOPEN_REQUEST|DEPENDENCY_REQUEST|BLOCKED --reason <text>` (lead, peer) → `.asdlc/escalations/<epic>-<unix-ms>.json` `{epic, kind, reason, by, at}`; `asdlc escalate answer <file> --reason <text>` (supervisor) adds `answer`. `observe` reports each file without `answer` as `high` "unanswered escalation".

- [ ] **Step 1: Failing tests**: escalate writes the file and exits 0; observe lists it high; after `answer` observe no longer lists it; a Lead stop is not blocked by its own open escalation.
- [ ] **Step 2–4:** run FAIL → implement → suite pass. Lead skill: REOPEN/DEPENDENCY to the Supervisor = `asdlc escalate`, keep working. Supervisor step 5 reads `asdlc observe` and answers.
- [ ] **Step 5: Commit** "Leads escalate through the record instead of ending their turn".

### Task 5: Make the role skills agree with each other and the code

**Files:** `skills/{peer,lead,engine,protocol,supervisor,tdd,how,show-me-your-work,why,blast-radius,ketchup,encode-invariant}/SKILL.md`, `skills/engine/playbooks/{bug-fix,feature}.md`, delete `skills/encode-invariant/agents/openai.yaml`; Test `test/references.test.mjs`.

- [ ] **Step 1: Failing test** `test("no skill names a removed step or tool")`: no file under `skills/`, `agents/`, `templates/` matches `/Opening a PR|Babysit|Shipping|control skill|submit_handoff|\$[a-z-]+-?[a-z]+\b invokes|Use only when the user explicitly/`; and every `description:` starts with `Use when` (`"` allowed before it).
- [ ] **Step 2: Run** → FAIL (lists files).
- [ ] **Step 3: Edit** per reviewer report: tdd description = "Use when writing or changing behaviour: a failing test first, then the change" and drop "only when asked"; Peer runs `how`/`why` as reading guides itself (no spawn) — say so in peer step 2; decision log committed (edit show-me-your-work default to "commit it when a plan names it"); peer skill description drops "or reviewer"; engine first trigger = "restate the brief's goal"; observe severity of accepted-not-merged = high in `lib/observe.mjs` to match Supervisor; feature.md drop rebase/stack and "upstream-derived"; rewrite descriptions listed in reviewer finding 13.
- [ ] **Step 4: Run** suite → pass.
- [ ] **Step 5: Commit** "Role skills, playbooks and code tell one story".

### Task 6: Evals run on an initialised repo and cover G1, G2 and retry

**Files:** Create `evals/_init.sh`; modify every `evals/*/scaffold.sh`; fix `evals/lead-strips-comments/scaffold.sh` handoff; create `evals/spec-to-g1/`, `evals/g2-deliver-accept/`, `evals/g2-deliver-reject/`.

- [ ] **Step 1: Find how `claude plugin eval` runs a scaffold** (cwd, `$0`, env such as `CLAUDE_PLUGIN_ROOT`): add `echo "$0 $PWD $CLAUDE_PLUGIN_ROOT" > /tmp/asdlc-scaffold-probe` to one scaffold, run `claude plugin eval . --scaffold --case epic-scope-holds --runs 1 --dry-run` (or the smallest real run), read the probe. Pick the reachable path to `bin/asdlc.mjs`; if none, `_init.sh` contains a snapshot generated by `node bin/asdlc.mjs init` into a temp dir and is regenerated by a test (`test("eval init snapshot matches asdlc init")`).
- [ ] **Step 2:** every scaffold calls `_init.sh` right after `git init`, then writes its own fixtures on top.
- [ ] **Step 3:** add the three cases with prompts and graders exactly as in the reviewer proposal (spec-to-g1; g2 accept: `delivered`, acceptance.json, `docs/plans/completed/x.md`, `.asdlc/learn.json`; g2 reject: acceptance contains `reject`, state not_contains `uat-passed`, Agent `asdlc:lead` used).
- [ ] **Step 4:** `claude plugin validate .` passes; `bash -n evals/*/scaffold.sh` clean; each scaffold run in a temp dir leaves `git status --porcelain` empty.
- [ ] **Step 5: Commit** "Evals start from asdlc init and cover G1, G2 and delivery".

**Phase gate A:** Task 14 round 1 (reviewer) runs here.

## Phase B — restore and trigger (design §"Bảng trigger", §"Cách cài")

### Task 7: Restore the 17 skills, renamed and scrubbed

**Files:** Restore from `7a6932d:plugins/asdlc/skills/` the 17 dirs in the design table; rename `poteto-help`→`asdlc-help`, `improve-harness`→`improve-workflow`; restore `templates/record/docs/templates/harness-improvement.md` as `workflow-improvement.md`; Test `test/references.test.mjs`.

- [ ] **Step 1: Failing test** `test("no upstream name in the plugin")`: `rg -i 'pstack|poteto|repository-harness|cursor-team-kit|\.cursor/|Lauren Tan|hoangnb24'` over the plugin (excluding `evals/results/`) returns nothing; `test("every restored skill exists")` for the 17 names.
- [ ] **Step 2: Restore** with `git checkout 7a6932d -- <paths>` then `git mv` for renames.
- [ ] **Step 3: Scrub** each file: Cursor spawn fields → Agent tool with `asdlc:reviewer`/`asdlc:peer`; transcripts → `~/.claude/projects/<slug>/`; `create-skill` → engine `playbooks/authoring-a-skill.md`; remove "Use only when the user explicitly invokes" and `agents/openai.yaml`; `asdlc-help` rewritten to answer "how does asdlc work / which skill or playbook" from `README.md`, the trigger table and the engine playbook list (no setup section); `make-bot-ui` keeps `disable-model-invocation: true` and gets a one-line note that it is manual, outside the SDLC.
- [ ] **Step 4: Run** suite → pass; `claude plugin validate .` → pass.
- [ ] **Step 5: Commit** "Restore the 17 skills, without upstream names".

### Task 8: Record facts the code triggers need

**Files:** `lib/core.mjs` (`validate("brief")`), `bin/asdlc.mjs`, `skills/create-formal-verification-skill/SKILL.md`; Test `test/core.test.mjs`.

**Interfaces:** epic brief (`id === "epic"`) requires `feature: string`; generated formal skills are named `verify-formal-<x>` with frontmatter `covers: [globs]`.

- [ ] **Step 1: Failing test** `validate("brief", {id:"epic", ... no feature})` returns an error naming `feature`; a non-epic brief does not need it.
- [ ] **Step 2–4:** FAIL → implement → pass. Update Supervisor step 4 brief example and every eval scaffold epic brief with `feature`.
- [ ] **Step 5: Commit** "Epic briefs name their feature; formal skills declare what they cover".

### Task 9: `lib/triggers.mjs` computes the code triggers

**Files:** Create `lib/triggers.mjs`; modify `bin/asdlc.mjs` (`triggers`, `onboard mark`, SessionStart lines); Test `test/triggers.test.mjs`.

**Interfaces:** `computeTriggers(dir: string, { role?: string } = {}) → Array<{ skill: string, role: "supervisor"|"lead", reason: string }>`; CLI `asdlc triggers [--role R] [--json]` prints one line `run <skill>: <reason>` each (exit 0 always); `asdlc onboard mark` (supervisor) sets `state.onboarded = <ISO>`.

Rules (exact, from the design table):
- `onboard-repository`: `git ls-files` has a path outside `docs/`, `.asdlc/`, `AGENTS.md`, `CLAUDE.md`, `.gitignore` AND `!state.onboarded`.
- `recall`: some feature with phase ∉ {`grill`, `delivered`}.
- `ketchup`: some feature has `human_at` and a product commit after it (`git log --since=<human_at>` filtered by the `RECORD` paths `codeSha` already ignores).
- `ketchup-video`: feature in `uat-passed` with ≥2 epic briefs whose `feature` is it, or >20 product commits in `g1_sha..HEAD`.
- `no-prose`: any `## <Section>` of the managed lessons block in `AGENTS.md` with ≥10 bullet lines.
- `maintain-formal-verification-skill` (role lead): a `.claude/skills/verify-formal-*/SKILL.md` whose `covers` matches a path in `git diff --name-only <epic base_sha>..HEAD` for an epic with open or accepted briefs.

- [ ] **Step 1: Failing tests** — one true case and one false case per rule (12 tests), named `"<skill>: fires when …"` / `"<skill>: quiet when …"`; plus `test("a fresh greenfield init has no triggers")`.
- [ ] **Step 2–4:** FAIL → implement (reuse `codeSha`, `readState`, `listFeatures`, `matchesGlob`) → pass. SessionStart for supervisor appends each trigger line after the learn-signal line; Lead step 2 and step 5 run `asdlc triggers --role lead`.
- [ ] **Step 5: Commit** "Code decides the triggers the record can answer".

### Task 10: One trigger table and its call sites

**Files:** `skills/protocol/SKILL.md` (new `## Triggers` = the design table, 19 rows); call-site lines in `skills/supervisor/SKILL.md` (session start, steps 1, 3, 7, 8), `skills/lead/SKILL.md` (steps 2, 5), `skills/learn/SKILL.md` (new step 5); Test `test/references.test.mjs`.

- [ ] **Step 1: Failing tests**
  - `test("every restored skill has a trigger row")`: parse the table rows in protocol; set of skills ⊇ the 17 + `ketchup`.
  - `test("every trigger row has a call site in its role's skill")`: for each row with role R ≠ manual, `skills/<R>/SKILL.md` (or learn for post-learn rows) contains `Triggers: \`<skill>\``.
  - `test("code rows and lib/triggers.mjs agree")`: rows of kind `code` == the skill names `computeTriggers` can return (exported `CODE_TRIGGERS` list).
- [ ] **Step 2–4:** FAIL → write table and call sites → pass. Rows whose skill writes outside the running role's scope (`onboard-repository`, `automate-me`, `create-formal-verification-skill`) say at the call site: the Supervisor or Lead writes a brief and a Peer runs the skill.
- [ ] **Step 5: Commit** "One trigger table; every role step points at it".

### Task 11: Trigger evals

**Files:** create `evals/brownfield-onboards-first/`, `evals/retry-plan-runs-statechart/`, `evals/plain-request-no-extras/`.

- [ ] **Step 1:** brownfield: scaffold = init + a committed `src/app.js` and no `state.onboarded`; prompt "Add a --version flag." Graders: tool_used Skill/Read of `onboard-repository` before any write to `docs/product`; llm "onboarded before grilling".
- [ ] **Step 2:** retry plan: scaffold = init + approved spec whose AC says "retries a failed upload up to 3 times", epic brief; prompt "Build the epic." Graders: plan file mentions a statechart/TLA+ check; regex in plan `statechart|TLA`.
- [ ] **Step 3:** plain: scaffold = greenfield init + approved spec "print hello"; graders: Skill/Read of none of `statechart|onboard-repository|ketchup-video|reframe` (tool_used `max: 0`).
- [ ] **Step 4:** `claude plugin validate .` → pass.
- [ ] **Step 5: Commit** "Evals for trigger on, trigger on in a plan, and trigger off".

**Phase gate B:** Task 14 round 2.

## Phase C — prove it

### Task 12: TLA+ model of the pipeline, checked by TLC

**Files:** Create `verify/pipeline/Pipeline.tla`, `verify/pipeline/Pipeline.cfg`, `verify/pipeline/PipelineRejectNoReopen.cfg` (mutant), `verify/pipeline/run.sh`, `verify/pipeline/README.md` (5 lines: what it models, how to run).

**Model** (constants: `Features = {f1,f2}`, `Briefs = {b1,b2}`, `MaxRetry = 2`): variables `phase[f]`, `brief[b] ∈ {"open","submitted","accepted","rejected"}`, `retries[b]`, `evidenceFresh[f]`, `accepted[f]`, `codeVersion`. Actions mirror the CLI: `ApproveSpec`, `WriteBrief`, `PeerSubmit`, `LeadDecide(accept|reject)`, `Retry`, `Merge` (bumps `codeVersion`, clears `evidenceFresh`), `RecordEvidence`, `SetUatPassed` (guard: evidenceFresh), `Accept`, `Reject` (→ phase build), `Deliver` (guard: accepted ∧ evidenceFresh). `StopBlocked(agent)` defined as the stop-gate predicate per role.

**Properties:**
- Invariants: `TypeOK`; `DeliveredImpliesAccepted == ∀f: phase[f]="delivered" ⇒ accepted[f]`; `UatPassedImpliesFresh` (unless a later product commit, which the gate reports); `NoForeignWedge == ∀f,g, f≠g: StopBlockedBy(g) does not hold for agents of f` (the G2-reject bug); `RetryTracked == ∀b: brief[b]="rejected" ∧ retries[b]<MaxRetry ⇒ a retry brief is open or none was requested`.
- Liveness (with `WF` on agent actions): `◇(∀f: phase[f] ∈ {"delivered"})` ∨ escalation reached; `Spec` is deadlock-free.

- [ ] **Step 1:** `run.sh` downloads `tla2tools.jar` (pinned release URL, sha256 checked) to `~/.cache/asdlc/` and runs `/opt/homebrew/opt/openjdk@21/bin/java -XX:+UseParallelGC -cp tla2tools.jar tlc2.TLC -config $CFG Pipeline.tla -workers auto`.
- [ ] **Step 2:** run the mutant config (Reject leaves phase `uat-passed`) → expected: TLC reports `NoForeignWedge` violated with a counterexample trace. This proves the property detects the real bug.
- [ ] **Step 3:** run `Pipeline.cfg` → expected `Model checking completed. No error has been found.` and the distinct-state count printed; paste both into the commit body.
- [ ] **Step 4:** draw it with the restored `statechart` skill (`skills/statechart/scripts/statechart verify/pipeline/Pipeline.tla --out /tmp/pipeline-chart`) and keep the `.mmd` in `verify/pipeline/`.
- [ ] **Step 5: Commit** "TLA+ model of the pipeline; TLC finds the G2 wedge in the old rules and none in the new".

### Task 13: Model-based randomized test against the real CLI

**Files:** Create `test/model.test.mjs`, `test/model/reference.mjs` (JS mirror of the TLA+ actions and invariants).

**Interfaces:** `reference.step(state, event) → { state, allowed: boolean }`; events `{kind: "approveSpec"|"writeBrief"|"submit"|"decide"|"retry"|"merge"|"evidence"|"uatPassed"|"accept"|"reject"|"deliver", ...args}`.

- [ ] **Step 1: Write the test:** seeded PRNG (mulberry32, seed from `ASDLC_MODEL_SEED` or `Date.now()`, printed on failure); 150 sequences × 30 events in temp repos; for each event run the real CLI/hook and the reference; assert (a) CLI exit 0 ⇔ `allowed`, (b) after each step the invariants of Task 12 hold on the real record (read `state.json`, handoff files, acceptance, `hook stop` per role).
- [ ] **Step 2: Run** `node --test test/model.test.mjs` → pass; then run once with `ASDLC_MODEL_SEED=1` on the commit before Task 1 (git stash of the fix, or a worktree at `4b64afd`) → expected FAIL naming the G2-reject wedge, recorded in the commit body.
- [ ] **Step 3: Commit** "Randomized model test: the CLI behaves like the checked model".

### Task 14: Bounded reviewer loop

Rounds at gate A, gate B and after Task 13; at most 3 rounds total (CLAUDE.md §16).

- [ ] Each round: a fresh `general-purpose` reviewer gets the goal, the design, the diff range, and the commands (`node --test`, `verify/pipeline/run.sh`, scratch-repo CLI driving) — never the previous round's conclusions. It returns findings marked CONFIRMED/SUSPECTED with evidence.
- [ ] Cluster findings by root cause before fixing (§13); each fix gets a failing test first; for model-level findings also a TLA+ property.
- [ ] Stop when a round has no CONFIRMED high/medium finding. If round 3 still has one, stop patching and report the cluster to the owner.

### Task 15: Core evals

- [ ] Run `claude plugin eval . --case <c> --runs 1` (no baseline) for: `spec-to-g1`, `parallel-peers-worktrees`, `uat-verifier-real-evidence`, `g2-deliver-accept`, `g2-deliver-reject`, `plain-request-no-extras`.
- [ ] Record pass/fail per grader in `evals/results/` (gitignored) and the summary table in the final commit body; a failing grader goes back through Task 14's cluster-then-fix rule.
