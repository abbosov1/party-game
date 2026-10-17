#!/bin/bash
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
"$DIR/backend/venv/bin/python3" "$DIR/backend/view_db.py" "$@"
