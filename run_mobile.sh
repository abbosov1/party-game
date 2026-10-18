#!/bin/bash
set -e
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Ensure mobile/.env links to root .env if root exists
if [ -f "$DIR/.env" ] && [ ! -e "$DIR/mobile/.env" ]; then
  ln -sf ../.env "$DIR/mobile/.env" 2>/dev/null || cp "$DIR/.env" "$DIR/mobile/.env"
fi

echo "Starting Expo React Native mobile development server..."
cd "$DIR/mobile"
npx expo start

