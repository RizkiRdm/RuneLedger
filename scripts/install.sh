#!/usr/bin/env bash
set -euo pipefail

RUNLEDGER_HOME="${RUNLEDGER_HOME:-$HOME/.runledger}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="$RUNLEDGER_HOME/app"
BIN_DIR="$RUNLEDGER_HOME/bin"
DATA_DIR="$RUNLEDGER_HOME/data"
LOG_DIR="$RUNLEDGER_HOME/logs"
LOCAL_BIN="$HOME/.local/bin"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 20+ is required to run the local Runledger background server."
  exit 1
fi

mkdir -p "$APP_DIR" "$BIN_DIR" "$DATA_DIR" "$LOG_DIR" "$LOCAL_BIN"

echo "Building Runledger production bundle..."
(
  cd "$REPO_ROOT"
  npm run build
)

echo "Installing Runledger into $RUNLEDGER_HOME (existing data in $DATA_DIR is preserved)..."
rm -rf "$APP_DIR/dist" "$APP_DIR/daemon"
mkdir -p "$APP_DIR/daemon"
cp -R "$REPO_ROOT/dist" "$APP_DIR/dist"
cp "$REPO_ROOT/scripts/daemon/server.mjs" "$APP_DIR/daemon/server.mjs"
cp "$REPO_ROOT/scripts/runledger.sh" "$BIN_DIR/runledger"
chmod +x "$BIN_DIR/runledger"
ln -sf "$BIN_DIR/runledger" "$LOCAL_BIN/runledger"

echo ""
echo "Runledger installed successfully!"
echo "Make sure $LOCAL_BIN is on your PATH, then run:"
echo "  runledger start   # start in background"
echo "  runledger panel   # open Control Panel (Open / Update / Stop)"
echo "  runledger open    # open Runledger in your browser"
echo "  runledger stop    # stop background server"
