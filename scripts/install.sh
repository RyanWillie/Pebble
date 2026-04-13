#!/usr/bin/env bash
set -euo pipefail

# Pebble (pb) installer for pre-compiled binaries
# Usage: ./install.sh [--dir /custom/path]

INSTALL_DIR="${INSTALL_DIR:-/usr/local/bin}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dir)
      INSTALL_DIR="$2"
      shift 2
      ;;
    -h|--help)
      echo "Usage: ./install.sh [--dir /custom/path]"
      echo ""
      echo "Installs the pb binary to a directory on your PATH."
      echo ""
      echo "Options:"
      echo "  --dir <path>   Install directory (default: /usr/local/bin)"
      echo "                 Can also be set via INSTALL_DIR env var"
      echo ""
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BINARY="$SCRIPT_DIR/pb"

if [ ! -f "$BINARY" ]; then
  echo "Error: pb binary not found in $SCRIPT_DIR"
  echo "Make sure the 'pb' binary is in the same directory as this script."
  exit 1
fi

echo "Installing pb to $INSTALL_DIR..."
mkdir -p "$INSTALL_DIR"

if [ -w "$INSTALL_DIR" ]; then
  cp "$BINARY" "$INSTALL_DIR/pb"
  chmod +x "$INSTALL_DIR/pb"
else
  echo "(requires sudo)"
  sudo cp "$BINARY" "$INSTALL_DIR/pb"
  sudo chmod +x "$INSTALL_DIR/pb"
fi

# Verify it's on PATH
if command -v pb &>/dev/null; then
  echo "Done! pb $(pb --version 2>/dev/null || echo '') is ready."
else
  echo "Done! Binary installed to $INSTALL_DIR/pb"
  echo ""
  echo "Note: $INSTALL_DIR is not on your PATH."
  echo "Add it with:  export PATH=\"$INSTALL_DIR:\$PATH\""
fi

echo "Run 'pb --help' to get started."
