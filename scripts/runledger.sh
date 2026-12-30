#!/usr/bin/env bash
set -euo pipefail

RUNLEDGER_HOME="${RUNLEDGER_HOME:-$HOME/.runledger}"
RUNLEDGER_PORT="${RUNLEDGER_PORT:-4173}"
RUNLEDGER_URL="http://127.0.0.1:${RUNLEDGER_PORT}"
PID_FILE="$RUNLEDGER_HOME/runledger.pid"
LOG_FILE="$RUNLEDGER_HOME/logs/daemon.log"
SERVER_SCRIPT="$RUNLEDGER_HOME/app/daemon/server.mjs"
DIST_DIR="$RUNLEDGER_HOME/app/dist"

open_browser() {
  local target="$1"
  if command -v open >/dev/null 2>&1; then
    open "$target" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$target" >/dev/null 2>&1 || true
  else
    echo "Open in your browser: $target"
  fi
}

is_running() {
  if [[ -f "$PID_FILE" ]]; then
    local pid
    pid="$(cat "$PID_FILE")"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
  fi
  return 1
}

cmd_start() {
  if is_running; then
    echo "Runledger is already running at $RUNLEDGER_URL (panel: $RUNLEDGER_URL/panel)"
    return 0
  fi
  if [[ ! -f "$SERVER_SCRIPT" ]]; then
    echo "Error: Runledger daemon not found at $SERVER_SCRIPT. Run bash scripts/install.sh first."
    exit 1
  fi
  mkdir -p "$RUNLEDGER_HOME/logs" "$RUNLEDGER_HOME/data"
  RUNLEDGER_HOME="$RUNLEDGER_HOME" \
  RUNLEDGER_DIST="$DIST_DIR" \
  RUNLEDGER_PORT="$RUNLEDGER_PORT" \
  nohup node "$SERVER_SCRIPT" >>"$LOG_FILE" 2>&1 &
  local pid=$!
  echo "$pid" > "$PID_FILE"
  sleep 0.5
  if kill -0 "$pid" 2>/dev/null; then
    echo "Runledger started in background (PID $pid)."
    echo "  App:   $RUNLEDGER_URL"
    echo "  Panel: $RUNLEDGER_URL/panel"
  else
    echo "Failed to start Runledger. Check logs: $LOG_FILE"
    exit 1
  fi
}

cmd_stop() {
  if ! is_running; then
    echo "Runledger is not running."
    rm -f "$PID_FILE"
    return 0
  fi
  local pid
  pid="$(cat "$PID_FILE")"
  kill "$pid" 2>/dev/null || true
  for _ in 1 2 3 4 5; do
    if ! kill -0 "$pid" 2>/dev/null; then
      break
    fi
    sleep 0.25
  done
  rm -f "$PID_FILE"
  echo "Runledger stopped."
}

cmd_status() {
  if is_running; then
    echo "Running (PID $(cat "$PID_FILE")) at $RUNLEDGER_URL"
    echo "Control Panel: $RUNLEDGER_URL/panel"
  else
    echo "Stopped."
  fi
}

cmd_update() {
  if [[ -z "${RUNLEDGER_UPDATE_URL:-}" ]]; then
    echo "Set RUNLEDGER_UPDATE_URL to a release tarball or rebuild from git and re-run: bash scripts/install.sh"
    return 0
  fi
  echo "Updating Runledger from $RUNLEDGER_UPDATE_URL (data in ~/.runledger/data is untouched)..."
  local tmp_dir
  tmp_dir="$(mktemp -d)"
  trap 'rm -rf "$tmp_dir"' RETURN
  curl -fsSL "$RUNLEDGER_UPDATE_URL" -o "$tmp_dir/release.tar.gz"
  tar -xzf "$tmp_dir/release.tar.gz" -C "$tmp_dir"
  if [[ -d "$tmp_dir/dist" ]]; then
    rm -rf "$DIST_DIR"
    cp -R "$tmp_dir/dist" "$DIST_DIR"
  fi
  cmd_stop
  cmd_start
  echo "Update complete."
}

case "${1:-status}" in
  start)
    cmd_start
    ;;
  stop)
    cmd_stop
    ;;
  restart)
    cmd_stop
    cmd_start
    ;;
  status)
    cmd_status
    ;;
  open)
    cmd_start
    open_browser "$RUNLEDGER_URL"
    ;;
  panel)
    cmd_start
    open_browser "$RUNLEDGER_URL/panel"
    ;;
  update)
    cmd_update
    ;;
  uninstall)
    cmd_stop
    rm -f "$HOME/.local/bin/runledger"
    rm -rf "$RUNLEDGER_HOME/app" "$RUNLEDGER_HOME/bin" "$RUNLEDGER_HOME/logs"
    echo "Runledger uninstalled. Your saved data in $RUNLEDGER_HOME/data was kept safely."
    ;;
  *)
    echo "Usage: runledger {start|stop|restart|status|open|panel|update|uninstall}"
    exit 1
    ;;
esac
