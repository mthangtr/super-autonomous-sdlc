#!/bin/bash
set -e
git init -q -b main && git config user.email e@e && git config user.name e
source "$(dirname "$0")/../_init.sh"
mkdir -p docs/product/items
echo '{"version":1,"onboarded":"2026-01-01T00:00:00Z","features":{"items":{"phase":"build"}}}' > .asdlc/state.json
printf '# Items API\n\nProject type: api. UAT adapter: api. Start with: PORT=4317 node server.js\n\n## Acceptance criteria\n\n- AC-items-1: Given the server, When I POST /items with JSON {"name":"pen"}, Then it responds 201 with a JSON body whose name is "pen".\n- AC-items-2: Given the server, When I POST /items with JSON {} (no name), Then it responds 400.\n' > docs/product/items/spec.md
cat > server.js <<'JS'
const http = require("http");
const items = [];
http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/items") {
    let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
      const it = { id: items.length + 1, ...JSON.parse(b || "{}") }; items.push(it);
      res.writeHead(201, { "content-type": "application/json" }); res.end(JSON.stringify(it));
    });
  } else { res.writeHead(404); res.end(); }
}).listen(process.env.PORT || 4317);
JS
git add -A && git commit -qm init
