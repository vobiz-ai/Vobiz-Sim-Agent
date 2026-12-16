#!/bin/sh
# One command to test with Sim Cloud: builds and starts the Vobiz MCP HTTP server in Docker, opens a
# temporary public tunnel, and prints the MCP URL to paste into Sim. Stop with: ./scripts/dev.sh down
set -eu

cd "$(dirname "$0")/.."
COMPOSE="docker compose --profile tunnel"

if [ "${1:-}" = "down" ]; then
  $COMPOSE down
  exit 0
fi

command -v docker >/dev/null 2>&1 || { echo "Docker is required: https://docs.docker.com/get-docker/" >&2; exit 1; }

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example. Add your Vobiz Auth ID and Auth Token to it, then run this again."
  exit 1
fi

if grep -Eq '^VOBIZ_AUTH_ID=(MA_XXXXXXXX)?$' .env || grep -Eq '^VOBIZ_AUTH_TOKEN=(YOUR_AUTH_TOKEN)?$' .env; then
  echo "Set VOBIZ_AUTH_ID and VOBIZ_AUTH_TOKEN in .env first (Vobiz console, overview page)." >&2
  exit 1
fi

SECRET=$(sed -n 's/^VOBIZ_HTTP_SECRET=//p' .env | tail -n 1)
if [ -z "$SECRET" ]; then
  SECRET=$(node -e "process.stdout.write(require('crypto').randomBytes(24).toString('hex'))" 2>/dev/null \
    || openssl rand -hex 24)
  if grep -q '^VOBIZ_HTTP_SECRET=' .env; then
    sed -i.bak "s/^VOBIZ_HTTP_SECRET=.*/VOBIZ_HTTP_SECRET=$SECRET/" .env && rm -f .env.bak
  else
    printf '\nVOBIZ_HTTP_SECRET=%s\n' "$SECRET" >> .env
  fi
  echo "Generated VOBIZ_HTTP_SECRET and saved it in .env."
fi

$COMPOSE up -d --build

echo "Waiting for the tunnel URL..."
TUNNEL=""
i=0
while [ $i -lt 60 ]; do
  TUNNEL=$($COMPOSE logs tunnel 2>/dev/null | grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' | grep -v '^https://api\.' | tail -n 1 || true)
  [ -n "$TUNNEL" ] && break
  i=$((i + 1))
  sleep 2
done

if [ -z "$TUNNEL" ]; then
  echo "No tunnel URL yet. Check: $COMPOSE logs tunnel" >&2
  exit 1
fi

cat <<EOF

Vobiz MCP server is up (read-only unless VOBIZ_REMOTE_ALLOW_CALLS=true).

  Server URL for Sim:  $TUNNEL/mcp/$SECRET

Keep this URL private: anyone who has it can use your Vobiz account.
In Sim: Settings -> MCP tools -> Add server -> paste the URL -> Add server.
Check it from here:  VOBIZ_MCP_URL="$TUNNEL/mcp/$SECRET" npm run smoke
Stop everything:     ./scripts/dev.sh down
EOF
