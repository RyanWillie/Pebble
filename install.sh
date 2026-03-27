#!/usr/bin/env bash
set -euo pipefail

INSTALL_DIR="${INSTALL_DIR:-/usr/local/bin}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Check for bun
if ! command -v bun &>/dev/null; then
  echo "Error: bun is required to build pebble. Install it from https://bun.sh"
  exit 1
fi

echo "Installing dependencies..."
cd "$SCRIPT_DIR"
bun install --frozen-lockfile 2>/dev/null || bun install

echo "Compiling pebble..."
bun build src/index.ts --compile --outfile pb

echo "Installing pb to $INSTALL_DIR..."
if [ -w "$INSTALL_DIR" ]; then
  mv pb "$INSTALL_DIR/pb"
else
  sudo mv pb "$INSTALL_DIR/pb"
fi

echo "Done. Run 'pb --help' to get started."
