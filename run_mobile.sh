#!/bin/bash
set -e
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Ensure mobile/.env links to root .env if root exists
if [ -f "$DIR/.env" ] && [ ! -e "$DIR/mobile/.env" ]; then
  ln -sf ../.env "$DIR/mobile/.env" 2>/dev/null || cp "$DIR/.env" "$DIR/mobile/.env"
fi

# Suppress Linux Electron SUID sandbox issue for DevTools
export ELECTRON_DISABLE_SANDBOX=1

# Ensure modern ngrok v3 binary is used instead of deprecated ngrok v2
NGROK_BIN="$DIR/mobile/node_modules/@expo/ngrok-bin-linux-x64/ngrok"
if [ -x "/usr/local/bin/ngrok" ] && [ -d "$(dirname "$NGROK_BIN")" ]; then
  if [ ! -L "$NGROK_BIN" ] || [ "$(readlink "$NGROK_BIN")" != "/usr/local/bin/ngrok" ]; then
    rm -f "$NGROK_BIN"
    ln -sf /usr/local/bin/ngrok "$NGROK_BIN"
  fi
fi

# Default to --tunnel for seamless connection from physical phones (bypasses Wi-Fi / Proxy issues)
EXPO_MODE="${*:-"--tunnel"}"

echo "Starting Expo React Native mobile development server ($EXPO_MODE)..."
cd "$DIR/mobile"
npx expo start $EXPO_MODE

