#!/usr/bin/env bash
set -euo pipefail

# Zero-clone one-line installer for Runledger via GitHub Releases.
# Usage:
#   sh <(curl -fsSL https://raw.githubusercontent.com/OWNER/REPO/main/scripts/install.sh)
# Optional override:
#   RUNLEDGER_REPO="your-user/runledger" sh <(curl -fsSL https://raw.githubusercontent.com/your-user/runledger/main/scripts/install.sh)

REPO="${RUNLEDGER_REPO:-OWNER/REPO}"
RUNLEDGER_HOME="${RUNLEDGER_HOME:-$HOME/.runledger}"
APP_DIR="$RUNLEDGER_HOME/app"
BIN_DIR="$RUNLEDGER_HOME/bin"
DATA_DIR="$RUNLEDGER_HOME/data"
LOG_DIR="$RUNLEDGER_HOME/logs"
LOCAL_BIN="$HOME/.local/bin"
TMP_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

if ! command -v curl >/dev/null 2>&1; then
  echo "Error: curl is required to download Runledger."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 20+ is required to run the local Runledger background server."
  echo "Install Node.js from https://nodejs.org and re-run this command."
  exit 1
fi

if [ "$REPO" = "OWNER/REPO" ]; then
  echo "Note: Set RUNLEDGER_REPO=your-user/your-repo before running this installer from a forked repo."
  exit 1
fi

mkdir -p "$APP_DIR" "$BIN_DIR" "$DATA_DIR" "$LOG_DIR" "$LOCAL_BIN"

echo "Checking latest Runledger release from github.com/${REPO}..."
MANIFEST_URL="https://github.com/${REPO}/releases/latest/download/version.json"
MANIFEST_FILE="$TMP_DIR/version.json"
curl -fsSL "$MANIFEST_URL" -o "$MANIFEST_FILE"

VERSION="$(node -e "const m=JSON.parse(require('fs').readFileSync('$MANIFEST_FILE','utf8')); process.stdout.write(String(m.version||''));")"
ARCHIVE_URL="$(node -e "const m=JSON.parse(require('fs').readFileSync('$MANIFEST_FILE','utf8')); process.stdout.write(String(m.daemonArchiveUrl||''));")"

if [ -z "$VERSION" ] || [ -z "$ARCHIVE_URL" ]; then
  echo "Error: Could not resolve latest Runledger release archive from $MANIFEST_URL"
  exit 1
fi

echo "Downloading Runledger v${VERSION} (no git clone needed)..."
ARCHIVE_FILE="$TMP_DIR/runledger.tar.gz"
curl -fsSL "$ARCHIVE_URL" -o "$ARCHIVE_FILE"
tar -xzf "$ARCHIVE_FILE" -C "$TMP_DIR"

echo "Installing into $RUNLEDGER_HOME (existing data in $DATA_DIR is preserved)..."
rm -rf "$APP_DIR/dist" "$APP_DIR/daemon"
mkdir -p "$APP_DIR/daemon"
cp -R "$TMP_DIR/runledger/dist" "$APP_DIR/dist"
cp "$TMP_DIR/runledger/daemon/server.mjs" "$APP_DIR/daemon/server.mjs"
cp "$TMP_DIR/runledger/runledger" "$BIN_DIR/runledger"
chmod +x "$BIN_DIR/runledger"
ln -sf "$BIN_DIR/runledger" "$LOCAL_BIN/runledger"

echo "$VERSION" > "$RUNLEDGER_HOME/version"

echo ""
echo "Runledger v${VERSION} installed!"
echo "Starting background runner on http://127.0.0.1:4173 ..."
"$BIN_DIR/runledger" start || true
echo ""
echo "Useful commands:"
echo "  runledger panel   # Open Control Panel (Open / Update / Stop)"
echo "  runledger open    # Open Runledger in your browser"
echo "  runledger stop    # Stop background server"
