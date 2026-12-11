---
name: learn
description: Use when the asdlc session context reports new failure signals, after a feature is delivered, or when the same mistake shows up twice - to turn rejections, failed UAT, escalations and G2 rejections into lessons in AGENTS.md.
---

# Learn

Lessons are for the next agent, so each one must change what that agent does.

1. **Collect.** `.asdlc/bin/asdlc learn collect` lists the failure signals since the last pass: rejected handoffs, failed or blocked handoffs, escalations, UAT records that were not VERIFIED, and G2 rejections. Read the referenced files for any signal whose detail is too short to judge.

2. **Group by cause.** Several signals with one cause make one lesson. A one-off environment hiccup with no repeat makes none.

3. **Write each lesson as the behaviour to adopt**, specific enough to act on: "Assert the exact output string an AC quotes, not a substring" rather than "test better". Add it with `.asdlc/bin/asdlc learn add --section <Testing|Briefs|UAT|Environment|Process> --lesson "<behaviour>" --evidence "<handoff id, AC id or file>"`. 

   A cause seen in two or more signals is a mistake class: run **correct** (`../correct/SKILL.md`) on it to choose the check that makes the mistake impossible (architecture, type, a lint whose error names the fix, or a test). Record that choice as `docs/decisions/encode-<slug>.md` from `docs/templates/decision.md`: the check, the file it will live in (a path such as `eslint.config.js` or `scripts/premerge.sh`, even when that file does not exist yet), the command that runs it, and the error text. Building it goes through the fast path (spec, G1, one Lead), which may use **encode-invariant** for the guard and its positive and negative proof. The lesson then points at the decision.

4. **Run the post-learn triggers** (`asdlc:protocol`, Triggers; `.asdlc/bin/asdlc triggers` lists the code ones):
   - Triggers: `reflect` when a mistake class traces to a project skill that taught it; the human approves the edit and a maintenance epic makes it.
   - Triggers: `no-prose` when a lessons section has 10 or more lines; a maintenance epic makes the changes it proposes.
   - Triggers: `improve-workflow` when a signal repeats although a lesson about it already exists; its change and rerun go through a maintenance epic.
   - Triggers: `automate-me` when the same correction from the human appears in two or more features; the human approves the draft and a maintenance epic writes it.

5. **Report.** For each mistake class, name its encode decision file, the check it calls for, the file path it will live in and the command that runs it, and the error text the next agent will see; for each other signal, its lesson or the reason it teaches nothing.

6. **Close the pass.** `.asdlc/bin/asdlc learn mark`. Done when every signal is covered by a lesson, every mistake class by an encode decision, and every other signal by a stated reason it teaches nothing.
