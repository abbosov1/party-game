#!/bin/bash
set -e
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "Starting Expo React Native mobile development server..."
cd "$DIR/mobile"
npx expo start
