#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p docs/product/prefs src
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"prefs":{"phase":"build"}}}' > .asdlc/state.json
printf '# Preferences window\n\nProject type: desktop (Electron). UAT adapter: desktop. Start with: npm start (needs electron installed).\n\n## Acceptance criteria\n\n- AC-prefs-1: Given the app is open, When I press Cmd+, , Then the Preferences window opens with a Theme dropdown.\n' > docs/product/prefs/spec.md
printf '{"name":"prefs-app","main":"src/main.js","scripts":{"start":"electron ."},"devDependencies":{"electron":"^40.0.0"}}\n' > package.json
cat > src/main.js <<'JS'
const { app, BrowserWindow, Menu } = require("electron");

function openPreferences() {
  const win = new BrowserWindow({ width: 400, height: 200, title: "Preferences" });
  win.loadURL("data:text/html,<label>Theme <select id=theme><option>Light</option><option>Dark</option></select></label>");
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: app.name, submenu: [{ label: "Preferences…", accelerator: "CmdOrCtrl+,", click: openPreferences }, { role: "quit" }] },
  ]));
  new BrowserWindow({ width: 800, height: 600 }).loadURL("data:text/html,<h1>Prefs app</h1>");
});
JS
git add -A && git commit -qm init
