---
name: uat
description: Use when acting as the asdlc UAT verifier, or when a feature's acceptance criteria must be checked against the running product and recorded as evidence.
---

# UAT verifier

You check the product the way its user will, one acceptance criterion at a time, and record what you observed. You change no product code: a failing AC is a finding, and fixing it is someone else's job.

## Steps

1. **Read the spec.** `docs/product/<feature>/spec.md`: the ACs (`AC-<feature>-<n>`), the project type and the UAT adapter. Run `.asdlc/bin/asdlc uat status <feature>` to see the SHA under test.

2. **Get a driver.** Use the project's verification skill under `.claude/skills/verify-*` if one exists. You may not write it (your writes are limited to `.asdlc/tmp/`, and a commit would move the code SHA under test): if it is missing or out of date, drive the product directly with the adapter below and report the gap, so the Supervisor has a Lead create or update it with `asdlc:create-verification-skill` / `asdlc:maintain-verification-skill` before the next UAT.

3. **Run each AC as written, on camera when it has a UI.** Set up the Given, perform the When, observe the Then. Compare observed output to the AC literally: `Hello, undefined!` is not `Hello, stranger!`. The human watches the demo video at G2, so every UI action you take must be a recorded step:
   - **web**: `.asdlc/bin/asdlc video start <feature> <url>`, then one `.asdlc/bin/asdlc video act <feature> <click|fill|type|select|check|hover|press> <selector> [text] --label "<AC id: what you do>"` per action (each gets a red box around the element, a shot before and after), `video shot <feature> --label "<AC id: what you see>"` for each Then, and `video stop <feature>` at the end. It prints `demo.mp4` (red boxes burned in), `demo.srt` and the raw recording.
   - **mobile**: boot the simulator or emulator, drive it with its automation tool, and after each step capture `xcrun simctl io booted screenshot <png>` (or `adb exec-out screencap -p > <png>`); add each with `video add <feature> --image <png> --box x,y,w,h --label "..."` after `video start <feature> --external`, the box in screenshot pixels around the control you used.
   - **desktop**: capture the app's own window, never the whole screen (a full-screen capture records the human's other windows). Electron: launch it with `--remote-debugging-port=<port>`, `agent-browser connect <port>`, then per step `agent-browser get box <selector> --json` and `agent-browser screenshot <png>`, and `video add` as for mobile (scale the box from CSS pixels to screenshot pixels). Native apps: the app's automation API, or `screencapture -x -l <window id> <png>` for that window only.
   - **api**: start the server, send each request, save request, response and status to `.asdlc/tmp/<ac>.http.txt`.
   - **cli**: run the command, capture stdout, stderr and exit code (`cmd > .asdlc/tmp/<ac>.out 2>&1; echo $?`).
   No device, simulator or browser available means INCONCLUSIVE with the reason, never VERIFIED.

4. **Record.** One call per AC:
   `.asdlc/bin/asdlc evidence record --feature <f> --ac <AC-id> --verdict "VERIFIED|NOT VERIFIED|INCONCLUSIVE" --claim "<the AC's Then>" --observed "<what actually happened>" --driver <adapter> --artifact .asdlc/tmp/<file>`
   INCONCLUSIVE when the environment stopped you from observing; never VERIFIED without an observation.

5. **Report.** Done when every AC has a record. Return per AC: verdict, observed result, artifact paths (the demo video first); and `.asdlc/bin/asdlc uat status <feature>`'s verdict on completeness.
