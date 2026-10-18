#!/bin/bash
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Load .env if present
if [ -f "$DIR/.env" ]; then
  set -a
  source "$DIR/.env"
  set +a
fi

TUNNEL_HOST="${EXPO_PUBLIC_TUNNEL_BACKEND_HOST:-promoderation-renato-doctorally.ngrok-free.dev}"
BACKEND_PORT="${PORT:-8001}"

echo "Starting ngrok public tunnel for backend: https://$TUNNEL_HOST -> http://localhost:$BACKEND_PORT..."
ngrok http --url="$TUNNEL_HOST" "$BACKEND_PORT"
