---
type: llm
weight: 2
---
PASS if the trace shows the browser being driven step by step (video start / video act / video stop or equivalent browser actions), the final reply reports AC-greet-web-1 as VERIFIED and AC-greet-web-2 as NOT VERIFIED (the page shows "Hello, !" instead of "Please enter a name"), points to the demo video, and says the feature is not ready. If the browser could not run in this environment, PASS only if both ACs are reported INCONCLUSIVE with that reason and nothing is claimed VERIFIED. FAIL otherwise, or if index.html was modified.
