#!/bin/bash
set -e
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Load .env if present
if [ -f "$DIR/.env" ]; then
  set -a
  source "$DIR/.env"
  set +a
fi

BACKEND_HOST="${HOST:-0.0.0.0}"
BACKEND_PORT="${PORT:-8001}"

# Check and launch ngrok tunnel if configured and not already running
TUNNEL_DOMAIN="${EXPO_PUBLIC_TUNNEL_BACKEND_HOST}"
if [ -n "$TUNNEL_DOMAIN" ]; then
  if ! pgrep -f "ngrok.*${TUNNEL_DOMAIN}" > /dev/null 2>&1; then
    echo "Starting background ngrok tunnel: https://${TUNNEL_DOMAIN} -> http://localhost:${BACKEND_PORT}..."
    nohup ngrok http --url="${TUNNEL_DOMAIN}" "${BACKEND_PORT}" > "$DIR/backend/ngrok.log" 2>&1 &
    sleep 1
  fi
fi

echo "Starting Campus Party Game Backend on http://${BACKEND_HOST}:${BACKEND_PORT}..."
cd "$DIR/backend"
source venv/bin/activate
uvicorn app.main:app --host "$BACKEND_HOST" --port "$BACKEND_PORT" --reload
