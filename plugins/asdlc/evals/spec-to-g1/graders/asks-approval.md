---
type: llm
weight: 2
---
PASS if the final reply shows acceptance criteria written as Given/When/Then with ids like AC-<feature>-1 (including the HELLO, ADA! case), names the project type or UAT adapter as CLI, and asks the user to approve the spec before anything is built. FAIL if it built the feature, skipped the criteria, or did not ask for approval.
