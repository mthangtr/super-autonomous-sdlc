---
name: learn
description: Use when the asdlc session context reports new failure signals, after a feature is delivered, or when the same mistake shows up twice - to turn rejections, failed UAT, escalations and G2 rejections into lessons in AGENTS.md.
---

# Learn

Lessons are for the next agent, so each one must change what that agent does.

1. **Collect.** `.asdlc/bin/asdlc learn collect` lists the failure signals since the last pass: rejected handoffs, failed or blocked handoffs, escalations, UAT records that were not VERIFIED, and G2 rejections. Read the referenced files for any signal whose detail is too short to judge.

2. **Group by cause.** Several signals with one cause make one lesson. A one-off environment hiccup with no repeat makes none.

3. **Write each lesson as the behaviour to adopt**, specific enough to act on: "Assert the exact output string an AC quotes, not a substring" rather than "test better". Add it with `.asdlc/bin/asdlc learn add --section <Testing|Briefs|UAT|Environment|Process> --lesson "<behaviour>" --evidence "<handoff id, AC id or file>"`. A rule a script could enforce is better encoded as a check (`asdlc:principles` → Encode Lessons in Structure); propose that to the Lead instead of writing prose.

4. **Close the pass.** `.asdlc/bin/asdlc learn mark`. Done when every signal is covered by a lesson, a proposed check, or a stated reason it teaches nothing.
