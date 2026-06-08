#!/bin/bash
# Auto-restart wrapper for LiveKit Python voice agent.
# Handles crashes, user identity changes (exit 42), and clean shutdown (SIGTERM/SIGINT).
#
# Usage: ./run_agent.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

source .venv/bin/activate

RESTART_DELAY=2
MAX_RESTARTS=20
restart_count=0

cleanup() {
    echo "$(date '+%H:%M:%S')  Shutting down agent wrapper..."
    kill 0
    exit 0
}
trap cleanup SIGTERM SIGINT

echo "=== Voice Agent Wrapper Started ==="
echo "Log: /tmp/mimo_agent_stdout.log"
echo "Auto-restart: yes (max $MAX_RESTARTS, delay ${RESTART_DELAY}s)"
echo ""

while [ $restart_count -lt $MAX_RESTARTS ]; do
    echo "$(date '+%H:%M:%S')  Starting agent (attempt $((restart_count + 1))/$MAX_RESTARTS)..."

    set +e
    python -m src.agent >> /tmp/mimo_agent_stdout.log 2>&1
    exit_code=$?
    set -e

    echo "$(date '+%H:%M:%S')  Agent exited with code $exit_code"

    # exit 42 = user identity changed (normal, restart quickly)
    # exit 0   = clean shutdown (Ctrl+C)
    # exit 130 = SIGINT
    # exit 143 = SIGTERM

    if [ $exit_code -eq 0 ] || [ $exit_code -eq 130 ] || [ $exit_code -eq 143 ]; then
        echo "$(date '+%H:%M:%S')  Clean shutdown, exiting wrapper."
        break
    fi

    restart_count=$((restart_count + 1))
    echo "$(date '+%H:%M:%S')  Restarting in ${RESTART_DELAY}s..."
    sleep $RESTART_DELAY
done

if [ $restart_count -ge $MAX_RESTARTS ]; then
    echo "$(date '+%H:%M:%S')  ERROR: Max restarts ($MAX_RESTARTS) reached. Exiting."
    exit 1
fi
