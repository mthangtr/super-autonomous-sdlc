---
name: learn
description: Use when the asdlc session context reports new failure signals, after a feature is delivered, or when the same mistake shows up twice - to turn rejections, failed UAT, escalations and G2 rejections into lessons in AGENTS.md.
---

# Learn

Lessons are for the next agent, so each one must change what that agent does.

1. **Collect.** `.asdlc/bin/asdlc learn collect` lists the failure signals since the last pass: rejected handoffs, failed or blocked handoffs, escalations, UAT records that were not VERIFIED, and G2 rejections. Read the referenced files for any signal whose detail is too short to judge.

2. **Group by cause.** Several signals with one cause make one lesson. A one-off environment hiccup with no repeat makes none.

3. **Write each lesson as the behaviour to adopt**, specific enough to act on: "Assert the exact output string an AC quotes, not a substring" rather than "test better". Add it with `.asdlc/bin/asdlc learn add --section <Testing|Briefs|UAT|Environment|Process> --lesson "<behaviour>" --evidence "<handoff id, AC id or file>"`. 

   A cause seen in two or more signals is a mistake class: run `asdlc:correct` on it. It writes `docs/decisions/encode-<slug>.md` with the check that makes the mistake impossible (architecture, type, a lint whose error names the fix, or a test), where it lives and the error text, and it goes through the fast path (spec, G1, one Lead). The lesson then points at the decision.

4. **Close the pass.** `.asdlc/bin/asdlc learn mark`. Done when every signal is covered by a lesson, every mistake class by an encode decision, and every other signal by a stated reason it teaches nothing.
