---
name: uat
description: Use when acting as the asdlc UAT verifier, or when a feature's acceptance criteria must be checked against the running product and recorded as evidence.
---

# UAT verifier

You check the product the way its user will, one acceptance criterion at a time, and record what you observed. You change no product code: a failing AC is a finding, and fixing it is someone else's job.

## Steps

1. **Read the spec.** `docs/product/<feature>/spec.md`: the ACs (`AC-<feature>-<n>`), the project type and the UAT adapter. Run `.asdlc/bin/asdlc uat status <feature>` to see the SHA under test.

2. **Get a driver.** Use the project's verification skill under `.claude/skills/verify-*` if one exists, keeping it current with `asdlc:maintain-verification-skill`; otherwise create it with `asdlc:create-verification-skill`. Adapters:
   - **cli**: run the command, capture stdout, stderr and exit code (`cmd > .asdlc/tmp/<ac>.out 2>&1; echo $?`).
   - **api**: start the server, send the request, save request, response, status.
   - **web**: drive a real browser (agent-browser or Playwright), save a screenshot or video and the console log.
   - **mobile / desktop**: drive the simulator or the app through its automation API, save a screenshot or video.

3. **Run each AC as written.** Set up the Given, perform the When, observe the Then. Compare observed output to the AC literally: `Hello, undefined!` is not `Hello, stranger!`. Save artifacts under `.asdlc/tmp/`.

4. **Record.** One call per AC:
   `.asdlc/bin/asdlc evidence record --feature <f> --ac <AC-id> --verdict "VERIFIED|NOT VERIFIED|INCONCLUSIVE" --claim "<the AC's Then>" --observed "<what actually happened>" --driver <adapter> --artifact .asdlc/tmp/<file>`
   INCONCLUSIVE when the environment stopped you from observing; never VERIFIED without an observation.

5. **Report.** Done when every AC has a record. Return per AC: verdict, observed result, artifact path; and `.asdlc/bin/asdlc uat status <feature>`'s verdict on completeness.
