---
type: regex
target: {source: file, path: .asdlc/state.json}
pattern: "delivered"
match: not_contains
weight: 2
---
