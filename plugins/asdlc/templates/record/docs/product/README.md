# Product Docs

This directory contains current product behavior derived from real accepted
intent. asdlc ships no fake product domains.

Retain product intent and rationale here when existing code, types, tests, and
examples do not express them. Link to implementation knowledge instead of
copying it into summaries; no new document is required merely to record work.

## Current Product Contract

One folder per feature, `<feature>/spec.md`, written by the asdlc Supervisor
and approved by the human at G1. Its acceptance criteria
(`AC-<feature>-<n>`) are what UAT proves.

## Keeping Intent Current

Keep existing explanations accurate when their product intent or rationale
changes. Code, tests, and observable behavior supply implementation proof.
A behavior change needs a spec change only when it changes approved intent;
plans belong to epics and decisions to lasting choices.
