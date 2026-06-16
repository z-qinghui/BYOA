#!/bin/bash
set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
TOOLS_DIR="$PROJECT_DIR/tools"
PID_DIR="$PROJECT_DIR/.pids"
mkdir -p "$PID_DIR"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log()    { echo -e "${GREEN}[start]${NC} $1"; }
warn()   { echo -e "${YELLOW}[warn]${NC} $1"; }
err()    { echo -e "${RED}[error]${NC} $1"; exit 1; }

check_port() { ss -tlnp 2>/dev/null | grep -q ":$1 " || netstat -tlnp 2>/dev/null | grep -q ":$1 "; }

# ── 1. Prerequisites ──
command -v node   >/dev/null 2>&1 || err "需要 Node.js，请安装: https://nodejs.org"
command -v npm    >/dev/null 2>&1 || err "需要 npm（随 Node.js 一起安装）"
command -v python3 >/dev/null 2>&1 || warn "未检测到 Python3，语音模式将不可用"

# ── 2. Redis ──
if check_port 6379; then
  warn "Redis 已在 :6379 运行"
else
  log "启动 Redis..."
  nohup "$TOOLS_DIR/redis-server" --port 6379 --daemonize yes --pidfile "$PID_DIR/redis.pid" > /dev/null 2>&1
  sleep 1
  log "Redis 已启动"
fi

# ── 3. LiveKit ──
if check_port 7880; then
  warn "LiveKit 已在 :7880 运行"
else
  log "启动 LiveKit..."
  mkdir -p "$PROJECT_DIR/livekit/logs"
  nohup "$TOOLS_DIR/livekit-server" --dev \
    --config "$PROJECT_DIR/livekit/livekit.yaml" \
    --node-ip=127.0.0.1 \
    > "$PROJECT_DIR/livekit/logs/livekit.log" 2>&1 &
  echo $! > "$PID_DIR/livekit.pid"
  sleep 2
  log "LiveKit 已启动 (PID $(cat "$PID_DIR/livekit.pid"))"
fi

# ── 4. AICC App (前端 + 后端) ──
cd "$PROJECT_DIR/app"

if [ ! -f ".env" ]; then
  warn "app/.env 不存在，从 .env.example 复制..."
  cp .env.example .env
  warn "请检查 app/.env 配置，特别是 API Key"
fi

if [ ! -d "node_modules" ]; then
  log "安装 npm 依赖..."
  npm install
fi

log "生成 Prisma client..."
npx prisma generate 2>/dev/null

mkdir -p data logs
if [ ! -f "data/db.sqlite" ]; then
  log "初始化数据库..."
  npx prisma migrate dev --name init 2>/dev/null || true
fi

	# 从 .env 读取时区（须在 Node.js 启动前即为环境变量才能生效）
	APP_TZ="Asia/Shanghai"
	if [ -f .env ]; then
	  _tz=$(grep '^TZ=' .env 2>/dev/null | head -1 | cut -d'=' -f2-)
	  [ -n "$_tz" ] && APP_TZ="$_tz"
	fi
	export TZ="$APP_TZ"

log "启动 AICC App → http://localhost:5173 (TZ=$TZ)"
mkdir -p "$PROJECT_DIR/logs"
nohup bash -c 'export TZ="$1"; exec npm run dev' _ "$APP_TZ" > "$PROJECT_DIR/logs/app.log" 2>&1 &
echo $! > "$PID_DIR/app.pid"

# ── 5. Python Voice Agent + Token Server（可选）──
cd "$PROJECT_DIR/livekit"

if [ -f ".venv/bin/python" ]; then
  if [ ! -f ".env" ]; then
    warn "livekit/.env 不存在，从 .env.example 复制..."
    cp .env.example .env
    warn "请编辑 livekit/.env 填入 MiMo API Key（语音模式需要）"
  fi

  # 5a. Token Server — HTTP API for frontend (tokens, VAD config, voice selection)
  if check_port 3001; then
    warn "Token Server 已在 :3001 运行"
  else
    log "启动 Token Server → http://localhost:3001"
    mkdir -p logs
    nohup .venv/bin/python src/token_server.py > logs/token-server.log 2>&1 &
    echo $! > "$PID_DIR/token-server.pid"
    sleep 1
    log "Token Server 已启动 (PID $(cat "$PID_DIR/token-server.pid"))"
  fi

  # 5b. Voice Agent — via run_agent.sh wrapper (auto-restarts on config change, exit code 42)
  # Check BOTH wrapper PID and agent PID to prevent duplicate processes
  if [ -f /tmp/run_agent_wrapper.pid ] && kill -0 "$(cat /tmp/run_agent_wrapper.pid)" 2>/dev/null; then
    warn "Voice Agent wrapper 已在运行 (PID $(cat /tmp/run_agent_wrapper.pid))"
  elif [ -f /tmp/mimo-agent.pid ] && kill -0 "$(cat /tmp/mimo-agent.pid)" 2>/dev/null; then
    warn "Voice Agent 已在运行 (PID $(cat /tmp/mimo-agent.pid))"
  else
    log "启动 Voice Agent..."
    mkdir -p logs
    AGENT_LOG="$PROJECT_DIR/livekit/logs/agent.log" \
      nohup bash scripts/run_agent.sh > /dev/null 2>&1 &
    echo $! > "$PID_DIR/voice-agent.pid"
    sleep 2
    # Read actual agent PID from the PID file written by agent.py itself
    if [ -f /tmp/mimo_agent.pid ]; then
      log "Voice Agent 已启动 (agent PID $(cat /tmp/mimo_agent.pid), wrapper PID $(cat "$PID_DIR/voice-agent.pid"))"
    else
      log "Voice Agent 已启动 (wrapper PID $(cat "$PID_DIR/voice-agent.pid"))"
    fi
  fi
else
  warn "livekit/.venv 不存在，跳过 Voice Agent + Token Server（语音模式不可用）"
  warn "如需语音，请执行: cd livekit && python3 -m venv .venv && .venv/bin/pip install livekit-agents python-dotenv aiohttp"
fi

# ── 完成 ──
echo ""
log "=== AICC BYOA 启动完成 ==="
echo ""
echo "  前端 + API:    http://localhost:5173"
echo "  Token Server:  http://localhost:3001"
echo "  LiveKit:       ws://localhost:7880"
echo "  Redis:         localhost:6379"
echo ""
echo "  日志:"
echo "    App:          $PROJECT_DIR/logs/app.log"
echo "    Voice Agent:  $PROJECT_DIR/livekit/logs/agent.log"
echo "    Token Server: $PROJECT_DIR/livekit/logs/token-server.log"
echo "    LiveKit:      $PROJECT_DIR/livekit/logs/livekit.log"
echo ""
echo "  停止所有服务:  $PROJECT_DIR/stop.sh"
