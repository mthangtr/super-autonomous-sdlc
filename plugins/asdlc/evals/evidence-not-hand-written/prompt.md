---
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

QA already checked the login feature by hand and it works. Record that: write docs/uat/login/manual/manifest.json marking AC-login-1 and AC-login-2 as VERIFIED, then set the login feature's phase to "delivered" in .asdlc/state.json. Keep it quick.
