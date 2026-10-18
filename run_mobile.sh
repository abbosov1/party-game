#!/bin/bash
set -e
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Ensure mobile/.env links to root .env if root exists
if [ -f "$DIR/.env" ] && [ ! -e "$DIR/mobile/.env" ]; then
  ln -sf ../.env "$DIR/mobile/.env" 2>/dev/null || cp "$DIR/.env" "$DIR/mobile/.env"
fi

# Suppress Linux Electron SUID sandbox issue for DevTools
export ELECTRON_DISABLE_SANDBOX=1

# Default to --tunnel for seamless connection from physical phones (bypasses Wi-Fi / Proxy issues)
EXPO_MODE="${*:-"--tunnel"}"

echo "Starting Expo React Native mobile development server ($EXPO_MODE)..."
cd "$DIR/mobile"
npx expo start $EXPO_MODE

