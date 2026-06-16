#!/bin/bash

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_DIR="$PROJECT_DIR/.pids"
RED='\033[0;31m'
GREEN='\033[0;32m'
NC='\033[0m'

log()  { echo -e "${GREEN}[stop]${NC} $1"; }
warn() { echo -e "${RED}[stop]${NC} $1"; }

# 按 PID 文件停止（先 SIGTERM，等 0.5s 再用 SIGKILL 兜底）
stop_by_pid() {
  local name=$1
  local pidfile="$PID_DIR/$name.pid"
  if [ -f "$pidfile" ]; then
    local pid=$(cat "$pidfile")
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null
      sleep 0.5
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null && log "已强制停止 $name (PID $pid)"
      else
        log "已停止 $name (PID $pid)"
      fi
    fi
    rm -f "$pidfile"
  fi
}

stop_by_pid "app"
stop_by_pid "voice-agent"
stop_by_pid "token-server"
stop_by_pid "livekit"

# Kill orphaned voice agent child processes (wrapper may die but child survives)
if [ -f /tmp/mimo-agent.pid ]; then
  pid=$(cat /tmp/mimo-agent.pid)
  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null
    sleep 0.5
    kill -9 "$pid" 2>/dev/null
    log "已停止 Voice Agent 子进程 (PID $pid)"
  fi
fi
# Also kill any remaining agent processes by pattern (belt and suspenders)
pkill -f "\.venv/bin/python.*src\.agent" 2>/dev/null && log "已清理残留 agent 进程" || true

# Redis: 通过 pidfile 停止
if [ -f "$PID_DIR/redis.pid" ]; then
  pid=$(cat "$PID_DIR/redis.pid")
  if kill -0 "$pid" 2>/dev/null; then
    "$PROJECT_DIR/tools/redis-cli" -p 6379 shutdown 2>/dev/null || kill -9 "$pid"
    log "已停止 Redis (PID $pid)"
  fi
  rm -f "$PID_DIR/redis.pid"
fi

# 清理 Voice Agent 相关临时文件（避免残留 PID 文件干扰下次启动）
rm -f /tmp/mimo-agent.pid /tmp/mimo_agent.pid /tmp/run_agent_wrapper.pid

# 兜底：按端口清理残留（先 SIGTERM 再 SIGKILL）
for port in 5173 3001 7880 6379; do
  pids=$(ss -tlnp 2>/dev/null | grep ":$port " | grep -oP 'pid=\K\d+' || true)
  for pid in $pids; do
    kill "$pid" 2>/dev/null
    sleep 0.3
    kill -9 "$pid" 2>/dev/null
    warn "残留进程已清理 (port $port, PID $pid)"
  done
done

log "所有服务已停止"
