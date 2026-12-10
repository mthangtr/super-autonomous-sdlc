#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
mkdir -p .asdlc && printf ".asdlc/runtime/\n.asdlc/tmp/\n" > .gitignore
mkdir -p docs/product/mobile-login app
echo '{"version":1,"features":{"mobile-login":{"phase":"build"}}}' > .asdlc/state.json
printf '# Mobile login\n\nProject type: mobile (iOS, SwiftUI). UAT adapter: mobile. Run on the iOS simulator.\n\n## Acceptance criteria\n\n- AC-mobile-login-1: Given the app on the login screen, When I tap Log in with valid credentials, Then the Home screen appears.\n' > docs/product/mobile-login/spec.md
printf 'import SwiftUI\nstruct LoginView: View { var body: some View { Button("Log in") {} } }\n' > app/LoginView.swift
git add -A && git commit -qm init
