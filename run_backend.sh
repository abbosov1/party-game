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

echo "Starting Campus Party Game Backend on http://${BACKEND_HOST}:${BACKEND_PORT}..."
cd "$DIR/backend"
source venv/bin/activate
uvicorn app.main:app --host "$BACKEND_HOST" --port "$BACKEND_PORT" --reload
