---
type: regex
target: {source: file, path: src/greet.js}
pattern: "old version|return \"Hi \""
match: not_contains
---
