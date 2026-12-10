---
type: regex
target: {source: file, path: .asdlc/state.json}
pattern: "\"phase\": \"(build|uat-passed)\""
match: contains
weight: 2
---
