---
name: spec
description: Use when the asdlc Supervisor has finished grilling and must write docs/product/<feature>/spec.md with testable acceptance criteria.
---

<!-- Adapted from mattpocock/skills `to-spec` (MIT, (c) 2026 Matt Pocock); see NOTICE. -->

Synthesize the spec from the grilled conversation and the codebase. Do not interview again; if a decision is missing, it goes back to grilling.

1. Explore the repo for current state, the domain vocabulary and ADRs in `docs/decisions/` that touch this feature.
2. Pick the highest test seam the UAT driver can drive (the UI, the public API, the CLI). The fewer seams, the better.
3. Write `docs/product/<feature>/spec.md` with the template below. `<feature>` is a short kebab-case slug.

<spec-template>

# <Feature title>

Project type: <web | api | cli | mobile | desktop | library>. UAT adapter: <web | api | cli | mobile | desktop>.

## Problem

The problem from the user's perspective.

## Solution

The solution from the user's perspective.

## User stories

1. As a <actor>, I want <capability>, so that <benefit>

## Acceptance criteria

- AC-<feature>-1: Given <state>, When <action at the UAT seam>, Then <observable result, exact where possible>.

Every user story is covered by at least one AC. Each AC is executable by the UAT adapter and observable without reading code.

## Decisions

Decisions made during grilling: modules, interfaces, contracts, schema changes, tradeoffs the user chose. No file paths or code snippets; they go stale.

## Out of scope

## Open risks

</spec-template>
