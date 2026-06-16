# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

AICC BYOA (Bring Your Own Agent) — a Chinese-language demo system for a multi-channel, multi-agent intelligent contact center. Users interact via **text chat (SSE)** and **voice calls (LiveKit WebRTC)**; the backend performs intent recognition and parallel agent scheduling.

**Project structure:**
- `app/` — React 19 + TypeScript + Vite frontend + Express backend (merged, single project)
- `livekit/` — Python Voice AI Agent (LiveKit Agents SDK + MiMo ASR/TTS + AICC backend routing)

---

## Quick Start

```bash
cd "AICC BYOA"
./start.sh      # 一键启动 Redis + LiveKit + App + Voice Agent
./stop.sh       # 停止所有服务
```

`start.sh` 自动完成：
1. 启动 **Redis** (`:6379`) — 使用 `tools/redis-server`
2. 启动 **LiveKit Server** (`:7880`) — 使用 `tools/livekit-server`
3. 安装 npm 依赖 + Prisma 迁移 + 启动 **AICC App** (`:5173`)
4. 启动 **Python Voice Agent**（若 `livekit/.venv` 存在）+ **Token Server** (`:3001`)

浏览器打开 **http://localhost:5173**。

---

## Development Commands

Everything from `app/`:

```bash
cd app
npm install
npm run dev          # Vite + Express on http://localhost:5173 (single port, no proxy)
npm run build        # TypeScript check + Vite build → dist/
npm run lint         # ESLint (typescript-eslint + react-hooks + react-refresh)
npm run preview      # Preview production build

# Database
npx prisma generate  # Regenerate Prisma client after schema changes
npx prisma migrate dev --name <name>  # Create/run DB migrations
npm run db:seed      # Seed default intent patterns
```

**No tests are configured.**

Voice agent (from `livekit/`):

```bash
cd livekit
python3 -m venv .venv
source .venv/bin/activate
pip install livekit-agents python-dotenv aiohttp
cp .env.example .env   # 编辑填入 MIMOAPIKEY
python -m src.agent     # 手动启动（通常由 start.sh 自动启动）
```

---

## Architecture

Frontend and backend share the same Vite dev server on port 5173. Express is mounted as Vite middleware via `configureServer` in `vite.config.ts`. **Vite listens on `0.0.0.0`** so the Python voice agent on the same machine can call backend APIs.

### Service Topology (5 processes)

```
┌─────────────────────────────────────────────────────┐
│  start.sh 启动 5 个进程                               │
│                                                      │
│  1. Redis          :6379    (tools/redis-server)     │
│  2. LiveKit Server :7880    (tools/livekit-server)   │
│  3. AICC App       :5173    (Vite + Express)         │
│  4. Voice Agent    (内部)   (Python, LiveKit room)   │
│  5. Token Server   :3001    (Python, HTTP API)       │
└─────────────────────────────────────────────────────┘
```

### Frontend

**Routing:** Uses `HashRouter` (not BrowserRouter). All routes are hash-based:
- `/` — Home (landing page with GSAP scroll animations)
- `/#/config` — Agent configuration page (PC)
- `/#/demo` — Mobile demo (**text** chat + **voice** call, inside an iPhone frame)
- `/#/monitor` — Monitor dashboard (real-time stats, agent calls, channel usage, voice latency)

**Design System:** Custom dark "tech" aesthetic. Key colors are `cyan: #38F8FF`, `purple: #7B61FF`, `green: #00E5A0`. Glass-morphism cards are the dominant UI pattern. Tailwind config defines these as custom colors and utilities.

**Component Library:** `components/ui/` contains shadcn/ui primitives (Button, Dialog, Input, etc.). The project also uses Radix UI primitives directly. Custom components are in `components/` and `pages/`.

**State:** No global state library — all state is local React state. Config page stores agent configs in `localStorage` (`aicc_agent_config_v2`) and persists to backend on save.

**API Client:** `services/api.ts` exports typed functions for all backend endpoints. Uses relative paths (`API_BASE = ''`) since the backend serves both API and static files on the same origin. Voice token requests go to `TOKEN_SERVER = 'http://localhost:3001'`.

**Voice Hook:** `hooks/useLiveKitVoice.ts` — manages the full LiveKit room lifecycle (connect, publish mic, play remote audio, handle data messages for transcripts and latency).

### Backend

**Entry Point:** `server/server.js` — Express app mounted as Vite middleware. Modular routes under `server/routes/`.

**Project Structure:**
```
server/
├── config/index.js          # Centralized env var config with defaults
├── routes/
│   ├── config.js            # POST /api/v1/demo/config
│   ├── chat.js              # POST /api/v1/agent/chat (SSE streaming)
│   ├── channel.js           # POST /api/v1/channel/upgrade
│   ├── session.js           # GET /api/v1/session/:id
│   ├── agents.js            # GET /api/v1/agents/platforms
│   ├── monitor.js           # GET /api/v1/monitor/* (stats, calls, channels)
│   └── voice.js             # POST /api/v1/voice/* (LiveKit voice + latency)
├── services/
│   ├── db.js                # Prisma client wrapper (SQLite)
│   ├── cache.js             # Redis wrapper (with in-memory fallback)
│   ├── logger.js            # Console + file logging
│   ├── engine.js            # Intent recognition + agent orchestration
│   ├── auth.js              # JWT generation/verification
│   ├── voice-service.js     # LiveKit token generation + session management
│   ├── voice-latency-store.js  # In-memory ring buffer (100 entries) for ASR/LLM/TTS timing
│   ├── platforms/           # Agent platform API clients (ALL fully implemented)
│   │   ├── base.js          # Base client class
│   │   ├── fastgpt.js       # FastGPT API client
│   │   ├── coze.js          # Coze v3 async API (chat → poll retrieve → message list)
│   │   ├── dify.js          # Dify workflow/chat API
│   │   ├── bailian.js       # 阿里百炼 DashScope API
│   │   └── custom.js        # OpenAI-compatible /chat/completions
│   └── intent/              # Intent recognition modules
│       ├── keywords.js      # DB-backed keyword patterns
│       └── llm.js           # LLM-based classification (pluggable)
├── middleware/
│   ├── errorHandler.js      # Unified error response middleware
│   ├── validate.js          # Zod request validation middleware
│   └── requestLogger.js     # HTTP request logging middleware
├── utils/
│   ├── errors.js            # Custom error classes (AppError hierarchy)
│   └── validators.js        # Zod schemas for all API endpoints
└── server.js                # Express app entry point
```

**Data Layer (`services/db.js`):** Prisma ORM with SQLite. Schema in `prisma/schema.prisma`. Models: Session, Message, Config, AgentCall, ChannelStatus. Auto-cleans expired sessions every 60s.

**Auth (`services/auth.js`):** Custom JWT implementation using HMAC-SHA256 (not the `jsonwebtoken` package). Session JWTs expire in 24h.

**Orchestration Engine (`services/engine.js`):** The core logic flow:
1. **Intent Recognition** — Reads keyword patterns from the DB. Falls back to LLM classification if `LLM_INTENT_ENABLED=true`.
2. **Task Decomposition** — Maps intent to subtasks. Master agent handles intent recognition; child agents get assigned by intent type.
3. **Agent Dispatch** — `callAgent()` routes to platform-specific handlers via the `CLIENTS` dispatcher. All five platforms (FastGPT, Coze, Dify, Bailian, Custom) have full implementations; failures fall back to `mockFallback()`.
4. **Result Merge** — Parallel execution via `Promise.all()`, results concatenated with `\n\n`.

**Chat Endpoint (`POST /api/v1/agent/chat`):** SSE streaming. The backend splits the merged response into random-sized chunks and sends them at randomized intervals to simulate typing. The frontend's `streamChat()` in `services/api.ts` consumes this SSE stream.

**WebSocket (`/ws?sid=`):** Lightweight pub/sub scoped by session ID. Supports `ping`/`pong` and `message` broadcasting within a session.

**Error Handling:** Unified `errorHandler.js` middleware catches all errors. Custom error hierarchy: `AppError` → `ValidationError`, `NotFoundError`, `UnauthorizedError`, `AgentAPIError`, `SessionExpiredError`. Returns consistent JSON: `{ error: { code, message } }`.

**Request Validation:** All API endpoints validate input with Zod schemas (`utils/validators.js`). Invalid requests return 400 with detailed field errors.

**Logging:** `services/logger.js` — colored console output in dev, file rotation (`logs/app.log`, `logs/error.log`) in prod. Request logging via `requestLogger.js` middleware.

---

## Voice AI Pipeline

The voice call flow involves three components working together:

```
用户说话 → 浏览器 Mic → LiveKit WebRTC → Python Agent (MiMo ASR)
  → POST /api/v1/voice/chat/stream (SSE) → engine.js
    → Intent 识别 → 匹配 Agent → chatStream() 流式调用 FastGPT/Dify/Custom
  → SSE 逐句返回 → Python Agent 逐句 TTS → LiveKit → 浏览器扬声器
```

**流式管线（Phase 1+2）：** LLM 流式返回 → 按中文标点断句 → 逐句 `sess.say()` 播放。
第一句到达即开始 TTS 合成，不等完整回复。用户感知延迟从 ~2500ms 降至 ~1300ms。

**平台流式支持：** Custom（OpenAI 兼容）、FastGPT、Dify 已实现 `chatStream()`。
Coze、百炼仍走 batch `chat()`（`chatStream()` 默认回退到 batch）。

### Python Voice Agent (`livekit/src/`)

| File | Purpose |
|------|---------|
| `agent.py` | Main agent: connects to LiveKit room, runs AgentSession with custom STT/TTS/LLM |
| `mimo_stt.py` | MiMo ASR plugin — sends base64 WAV to MiMo `/v1/chat/completions` |
| `mimo_tts.py` | MiMo TTS plugin — streaming SSE (PCM16 per-chunk) + non-streaming (WAV fallback), connection reuse |
| `aicc_llm.py` | LLM plugin — routes voice dialog to AICC backend `POST /api/v1/voice/chat/stream` (SSE) |
| `token_server.py` | HTTP server on `:3001` — generates LiveKit tokens, manages voice/VAD/LLM config, restarts agent on config change |

**Key architectural decisions (see CHANGELOG.md for details):**
- `llm=None` in AgentSession — prevents SDK's built-in pipeline from creating conflicting speech handles
- Streaming LLM → sentence TTS: `AiccLLM.chat_stream()` yields sentences via SSE, each sentence spoken via `sess.say()` immediately (no waiting for full response)
- `TTSCapabilities(streaming=True)` — prevents SDK from wrapping TTS with StreamAdapter
- `SynthesizeStream._run()` splits text by `_FlushSentinel` (sentence boundary), each sentence streams independently via SSE (`stream: true, audio.format: "pcm16"`), pushing PCM16 chunks as they arrive (first-chunk latency ~300-500ms)
- `ChunkedStream._run()` preserves non-streaming path (WAV) for `sess.say()` compatibility
- Connection reuse: `TTS._http_session` (aiohttp) shared across all synthesize calls, closed via `TTS.aclose()`
- PID file (`/tmp/mimo-agent.pid`) prevents duplicate agent processes
- Playout timeout: 25 seconds (accommodates long TTS audio)
- Room name: `aicc-demo-room` (configured in `.env` and `voice-service.js`)

### Token Server (`livekit/src/token_server.py`)

Separate HTTP server on port 3001 that:
- Generates LiveKit access tokens for frontend (`GET /api/token`)
- Manages voice selection (8 MiMo voices: 冰糖/茉莉/苏打/白桦/Mia/Chloe/Milo/Dean)
- Manages VAD parameters (`min_silence_duration`, `min_speech_duration`, `activation_threshold`)
- Manages LLM config (`thinking_enabled`)
- Restarts the Python agent process on config changes (4-layer process cleanup)
- Cleans stale agent participants from LiveKit room via Server API

### Voice Latency Monitoring

Each voice interaction round is timed at three points:
- **ASR**: HTTP call duration measured inside `mimo_stt.py`
- **LLM**: Round-trip from agent → `POST /api/v1/voice/chat` → agent
- **TTS**: HTTP call duration measured inside `mimo_tts.py` (API time only, not playout)

The agent POSTs these metrics to `POST /api/v1/voice/latency`, stored in:
- **Memory**: `voice-latency-store.js` ring buffer (100 entries, fast reads for Monitor page)
- **SQLite**: `AgentCall` table (`sttTimeMs`, `llmTimeMs`, `ttsTimeMs`, `ttsFirstChunkMs`, `totalTimeMs` fields, matched by `agentCallId`)

On write, latency is persisted to both. On read, Monitor page tries memory first, falls back to AgentCall fields (survives restarts).

---

## Key File Mapping

| Concern | File |
|---------|------|
| Frontend routing | `app/src/App.tsx` |
| API client + types | `app/src/services/api.ts` |
| Voice hook (LiveKit) | `app/src/hooks/useLiveKitVoice.ts` |
| Intent recognition | `app/server/services/intent/keywords.js` |
| Agent orchestration | `app/server/services/engine.js` |
| Express server + routes | `app/server/server.js` |
| Database (Prisma) | `app/server/services/db.js` |
| Prisma schema | `app/prisma/schema.prisma` |
| JWT + token auth | `app/server/services/auth.js` |
| LiveKit token + sessions | `app/server/services/voice-service.js` |
| Voice latency store | `app/server/services/voice-latency-store.js` |
| Tailwind theme | `app/tailwind.config.js` |
| Vite config | `app/vite.config.ts` |
| Voice agent (Python) | `livekit/src/agent.py` |
| MiMo ASR plugin | `livekit/src/mimo_stt.py` |
| MiMo TTS plugin | `livekit/src/mimo_tts.py` |
| AICC LLM plugin | `livekit/src/aicc_llm.py` |
| Token/config server | `livekit/src/token_server.py` |
| Startup script | `start.sh` |
| Bug fix history | `CHANGELOG.md` |

---

## Agent Platform Integration

Five platforms are implemented with a uniform client interface (`services/platforms/base.js`):

| Platform | Status | Key Details |
|----------|--------|-------------|
| FastGPT | ✅ Fully implemented | `agent.apiKey` + `FASTGPT_BASE_URL` |
| Coze | ✅ Fully implemented | v3 async API: chat → poll retrieve → message list |
| Dify | ✅ Fully implemented | Workflow/conversation API, custom Base URL |
| 阿里百炼 | ✅ Fully implemented | DashScope API, APP_ID in URL path |
| Custom | ✅ Fully implemented | OpenAI-compatible `/chat/completions`, optional system prompt |

All API calls timeout at 15s and auto-fall back to mock responses on failure. The mock fallback preserves the agent name prefix (`【AgentName】回复内容`).

---

## MobileDemo Page Notes

`app/src/pages/MobileDemo.tsx` renders an iPhone frame (375×812px) with two mode tabs:

- **Text mode** — Functional chat with SSE backend integration. Has local keyword fallback when backend is unavailable.
- **Voice mode** — Full real-time voice call via LiveKit WebRTC:
  - Uses `useLiveKitVoice` hook for room connection, mic publish, remote playback
  - Real-time subtitles (user speech + agent reply)
  - Per-turn ASR/LLM/TTS latency visualization
  - Adjustable VAD sliders (silence duration, speech duration, activation threshold)
  - Mic mute toggle with audio level animation
  - Call/end-call with confirmation dialog

Session ID is parsed from the hash query string (`window.location.hash`). The QR code generated on the Config page encodes either a backend session (`sid=xxx`) or a client-side config (`cfg=xxx`).

---

## Monitor Dashboard Notes

`app/src/pages/Monitor.tsx` displays real-time statistics from the backend:

- **Stats cards** — Active sessions, total sessions today, avg response time, success rate
- **Platform distribution** — Bar chart of per-platform agent call counts
- **Channel distribution** — Text/voice usage breakdown
- **Voice latency panel** — ASR/LLM/TTS stacked progress bars with per-turn breakdown, response quality assessment (green/yellow/red thresholds)
- **Calls table** — Recent agent calls with channel labels and latency indicators
- **Active sessions dialog** — Sortable list with continue-action links

Data auto-refreshes every 10 seconds. Backend APIs at `GET /api/v1/monitor/*` and voice latency via `voice-latency-store.js`.

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/v1/demo/config` | Save agent configuration |
| `POST` | `/api/v1/agent/chat` | SSE streaming chat |
| `POST` | `/api/v1/channel/upgrade` | Channel upgrade (text→voice) |
| `GET` | `/api/v1/session/:id` | Get session history |
| `GET` | `/api/v1/agents/platforms` | Supported platform list |
| `GET` | `/api/v1/monitor/*` | Monitor stats/calls/channels |
| `POST` | `/api/v1/voice/start` | Generate LiveKit token + start voice session |
| `POST` | `/api/v1/voice/stop` | Stop voice session |
| `GET` | `/api/v1/voice/status` | Check voice session status |
| `POST` | `/api/v1/voice/chat` | Voice dialog bridge (agent → engine, batch) |
| `POST` | `/api/v1/voice/chat/stream` | Voice dialog bridge (agent → engine, SSE streaming) |
| `POST` | `/api/v1/voice/latency` | Record ASR/LLM/TTS timing |
| `GET` | `/health` | Health check |

---

## Environment Variables

### app/.env

```bash
PORT=3000                           # Backend port (controlled by vite.config.ts in dev)
NODE_ENV=development
DATABASE_URL="file:./data/db.sqlite" # SQLite file path
JWT_SECRET=aicc-demo-secret         # Change in production

# LiveKit (must match tools/livekit-server + livekit/livekit.yaml)
LIVEKIT_HOST=http://localhost:7880
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secretsecretsecretsecret1234

# Agent platforms
FASTGPT_BASE_URL=https://cloud.fastgpt.cn/api

# Optional
MAX_HISTORY_MESSAGES=20
MOCK_FALLBACK_ENABLED=false
```

### livekit/.env

```bash
MIMOAPIKEY=tp-xxxxxxxxxxxxxxxx     # MiMo API Key (required for voice)
MIMO_BASE_URL=https://token-plan-cn.xiaomimimo.com/v1
LIVEKIT_URL=ws://localhost:7880
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secretsecretsecretsecret1234
AICC_BACKEND_URL=http://localhost:5173
ROOM_NAME=aicc-demo-room
```

---

## Project History & Context

This codebase was built incrementally by AI agents (Kimi + Claude) in multiple phases.

### Code Provenance

- **`app/` (frontend + backend):** Initially built by Kimi agent as separate `app/` (frontend) and `aicc-backend/` (backend) projects. **Merged by Claude Code** into a single Vite+Express project where Express runs as Vite middleware on a single port.
- **`livekit/` (voice agent):** Built by Claude Code using the LiveKit Agents SDK (Python), with custom MiMo STT/TTS plugins and AICC backend LLM routing.

### Reference Documents

- **[`plan.md`](plan.md)** — Original implementation plan (7 stages)
- **[`CHANGELOG.md`](CHANGELOG.md)** — Bug fix record. Covers: TTS silence root cause (dual speech conflict), TTS serial→parallel optimization, playout timeout, agent duplicate prevention, room name conflicts, TTS streaming SSE rewrite (MiMo v2.5). **Read this before debugging voice issues.**

### Known Limitations

1. **SQLite** is sufficient for demo but not for high-concurrency production. Prisma schema is compatible with PostgreSQL migration.
2. **LLM Intent Recognition** is stubbed and requires `LLM_INTENT_ENABLED=true` + valid LLM endpoint configuration.
3. **Monitor page** uses polling (10s interval). WebSocket push for real-time updates is planned.
4. **No tests** — the project has no unit, integration, or E2E tests.
5. **Voice agent** requires MiMo API key (`MIMOAPIKEY`). Without it, voice mode is unavailable.
6. **Token server** (`livekit/src/token_server.py`) runs on port 3001 and must be started separately (or by `start.sh`) for voice mode to work.
