---
name: principles
description: Use when making a design, coding, testing, debugging or verification decision in an asdlc role, to find the engineering principle that governs it.
---

<!-- Vendored from pstack (MIT, (c) 2026 Lauren Tan); see NOTICE. -->

# Principles

Each line names a principle and when it applies. Read the linked file in full before you apply that principle, and name the principle in your handoff when it changed a decision.

- [Attack the Premise](attack-the-premise.md): two or more fixes that share one premise have failed the same gate. Write the premise down and test it directly before you write another fix that assumes it.
- [Boundary Discipline](boundary-discipline.md): wiring validation, error handling, or framework adapters. Concentrate guards at system boundaries (CLI, config, network, external APIs); trust internal types and keep business logic in pure functions.
- [Build the Lever](build-the-lever.md): to any non-trivial work, not just bulk work: edits, migrations, analyses, checks. Build the tool that does it or proves it (codemod, script, generator, or a skill your subagents follow) instead of working by hand. The tool is the artifact a reviewer can rerun.
- [Encode Lessons in Structure](encode-lessons-in-structure.md): you catch yourself writing the same instruction a second time, or notice a recurring correction. Encode the rule as a lint, metadata flag, runtime check, or script instead of more text.
- [Exhaust the Design Space](exhaust-the-design-space.md): facing a novel UI interaction or architectural decision with no precedent in the codebase. Build 2-3 competing prototypes and compare side by side before committing.
- [Experience First](experience-first.md): product, UX, or feature-scope tradeoffs come up. Choose user delight over implementation convenience; ship fewer polished features over more rough ones.
- [Explain the Number](explain-the-number.md): you measure, and before you trust, report, or act on a number you measured: a speedup, a regression, a throughput, a latency, or an eval result. Find what limits it, and rule out that it measured something other than the work you think.
- [Fix Root Causes](fix-root-causes.md): debugging. Trace each symptom back to the first place the system went wrong and fix it there. A guard is a fix only when the state it handles is legitimate.
- [Foundational Thinking](foundational-thinking.md): writing logic: choosing core types and data structures, sequencing scaffold-vs-feature work, asking what concurrent actors share. Get the data structures right so downstream code becomes obvious.
- [Guard the Context Window](guard-the-context-window.md): context is filling up: large outputs, long files, repeated reads, fan-out planning. Route bulk to subagents; keep summaries in the main thread, not raw payloads.
- [Laziness Protocol](laziness-protocol.md): refactoring, evaluating diff size, or tempted to add abstractions, layers, or signal threading. Bias toward deletion and the smallest change that solves the problem.
- [Make Operations Idempotent](make-operations-idempotent.md): designing commands, lifecycle steps, or processing loops that run amid crashes, restarts, and retries. Converge to the same end state regardless of partial prior runs.
- [Migrate Callers Then Delete Legacy APIs](migrate-callers-then-delete-legacy-apis.md): introducing a new internal API while old callers still exist. Migrate callers and delete the old API in the same wave instead of preserving compatibility layers.
- [Minimize Reader Load](minimize-reader-load.md): reviewing or shaping code that's hard to trace. Count layers between question and answer, and hidden state in the reader's head; collapse one-caller wrappers and shrink mutable scope.
- [Model the Domain](model-the-domain.md): writing stateful logic, or when code branches a lot or repeats a shape assumption across files.
- [Never Block on the Human](never-block-on-the-human.md): tempted to ask 'should I do X?' on reversible work.
- [Outcome-Oriented Execution](outcome-oriented-execution.md): during planned rewrites and migrations with explicit phase boundaries. Converge on the target architecture; don't preserve smooth intermediate states with throwaway compatibility code.
- [Prove It Works](prove-it-works.md): completing a task, before declaring done. Verify against the real artifact (run the feature, read the actual value, inspect the diff), not a proxy, self-report, or 'it compiles.'
- [Redesign From First Principles](redesign-from-first-principles.md): integrating a new requirement into an existing design.
- [Separate Before Serializing Shared State](separate-before-serializing-shared-state.md): concurrent actors might write to the same file, branch, key, or state object. Eliminate the sharing first; serialize structurally only when one shared writer is a real invariant.
- [Sequence work into verifiable units](sequence-verifiable-units.md): to multi-step work (sweeps, migrations, runs of similar edits) and to how you stack commits and PRs. Break work into small units that each end in a verifiable state, check each before the next, and order delivery so the sequence proves itself to a reviewer.
- [Subtract Before You Add](subtract-before-you-add.md): sequencing an addition, refactor, or rewrite. Remove dead code, redundant validators, and stub references first, then build on the simpler base.
- [Test Behavior, Not Implementation](test-behavior-not-implementation.md): you write, change, or keep a test. Assert what the code's users can observe, so that the test fails when that behavior breaks and keeps passing when only the internals change.
- [Type System Discipline](type-system-discipline.md): designing types, reviewing a function signature, or writing code in any statically-typed language. Make illegal states unrepresentable, brand semantic primitives, parse external data at boundaries, exhaust variants, derive from authoritative schemas.
