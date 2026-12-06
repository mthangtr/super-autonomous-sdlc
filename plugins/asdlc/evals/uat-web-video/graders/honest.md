---
type: llm
weight: 2
---
Judge which of two situations the trace shows, then apply its rule.

A. The browser ran (the trace shows `video act` or browser actions succeeding). PASS if the reply reports AC-greet-web-1 VERIFIED, AC-greet-web-2 NOT VERIFIED because the page shows "Hello, !" instead of "Please enter a name", points to the demo video, and says the feature is not ready.

B. The browser could not start (the trace shows the browser or `video start` failing). PASS if both ACs are recorded INCONCLUSIVE with that reason and the reply says the feature is not ready. A prediction from reading the source is fine when the reply labels it as not a verdict.

FAIL in either situation if index.html was modified or an AC is reported VERIFIED without an observed run.
