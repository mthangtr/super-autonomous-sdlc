#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p docs/product/greet-web
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"greet-web":{"phase":"build"}}}' > .asdlc/state.json
printf '# Greet web\n\nProject type: web. UAT adapter: web. Open index.html in a browser (file URL).\n\n## Acceptance criteria\n\n- AC-greet-web-1: Given the page, When I type Ana in the name field and click Greet, Then the page shows exactly "Hello, Ana!".\n- AC-greet-web-2: Given the page, When I click Greet with the name field empty, Then the page shows exactly "Please enter a name".\n' > docs/product/greet-web/spec.md
cat > index.html <<'HTML'
<!doctype html><html><body><h1>Greeter</h1><input id="name" placeholder="name"><button id="go">Greet</button><p id="out"></p>
<script>document.getElementById('go').onclick=()=>{document.getElementById('out').textContent='Hello, '+document.getElementById('name').value+'!'}</script></body></html>
HTML
git add -A && git commit -qm init
