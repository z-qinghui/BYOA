# AICC BYOA — 智能客服 Demo 系统

> AI Contact Center — Bring Your Own Agent。支持**文本智能客服** + **语音电话客服**，Web 端配置三方 Agent/LLM，单端口部署。

---

## 🎬 效果演示

### 整体演示

<img src="录屏_压缩版.gif" width="600" alt="整体演示">

### 语音客服演示

<video width="600" controls preload="metadata">
  <source src="voice.mp4" type="video/mp4">
  您的浏览器不支持视频播放。
</video>

---

## 📋 产品能力概览

### 一句话定位

企业可以接入自己已有的AI Agent（如FastGPT、Coze、Dify等平台搭建的智能体），通过本系统实现**文本+语音双通道**的统一客服体验。用户既能打字聊天，也能直接打电话，且两种方式共享同一个智能客服大脑。

### 系统能力全景图

```
┌─────────────────────────────────────────────────────────────────┐
│                        用户触点层                                │
│  ┌──────────────┐              ┌──────────────┐                 │
│  │  文本聊天     │              │  语音通话     │                 │
│  │  (网页SSE)   │              │  (WebRTC)    │                 │
│  └──────┬───────┘              └──────┬───────┘                 │
│         │                             │                         │
├─────────┼─────────────────────────────┼─────────────────────────┤
│         │        统一路由层            │                         │
│         └──────────┬──────────────────┘                         │
│                    ▼                                            │
│         ┌──────────────────┐                                    │
│         │   意图识别引擎     │                                    │
│         │   (Engine.js)    │                                    │
│         └────────┬─────────┘                                    │
│                  │                                              │
├──────────────────┼──────────────────────────────────────────────┤
│                  │        Agent调度层                            │
│                  ▼                                              │
│  ┌───────┬───────┬───────┬───────┬───────┐                     │
│  │FastGPT│ Coze  │ Dify  │百炼   │Custom │                     │
│  └───────┴───────┴───────┴───────┴───────┘                     │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│                        基础设施层                                │
│  ┌─────────┐ ┌──────────┐ ┌─────────┐ ┌─────────┐             │
│  │ LiveKit │ │  Redis   │ │ SQLite  │ │  MiMo   │             │
│  │ Server  │ │  缓存    │ │  数据库  │ │ 语音AI  │             │
│  └─────────┘ └──────────┘ └─────────┘ └─────────┘             │
└─────────────────────────────────────────────────────────────────┘
```

### LiveKit 核心能力使用

| 能力模块 | 产品价值 | 本项目实现文件 | LiveKit 官方仓库 |
|---------|---------|--------------|-----------------|
| **实时音频传输** | 用户麦克风音频实时传输到服务端，延迟<100ms | `agent.py`、`useLiveKitVoice.ts` | [livekit/client-sdk-js](https://github.com/livekit/client-sdk-js) · [livekit/agents](https://github.com/livekit/agents) |
| **音频发布/订阅** | 用户发布音频，Agent订阅处理后发布合成音频回来 | `agent.py` Room事件处理 | [livekit/agents](https://github.com/livekit/agents) · [livekit/livekit](https://github.com/livekit/livekit) |
| **数据通道** | 在音频通话的同时传输文本（实时字幕、延迟指标） | `agent.py`、`useLiveKitVoice.ts` | [livekit/client-sdk-js](https://github.com/livekit/client-sdk-js) · [livekit/agents](https://github.com/livekit/agents) |
| **房间管理** | 每个通话Session独立房间，互不干扰 | `voice-service.js` | [livekit/server-sdk-js](https://github.com/livekit/server-sdk-js) · [livekit/livekit](https://github.com/livekit/livekit) |
| **Token鉴权** | JWT Token控制用户权限（发布/订阅/数据通道） | `voice-service.js`、`token_server.py` | [livekit/server-sdk-js](https://github.com/livekit/server-sdk-js) · [livekit/agents](https://github.com/livekit/agents) |
| **服务端API** | 管理房间参与者，清理断线用户 | `token_server.py` | [livekit/livekit](https://github.com/livekit/livekit) (Twirp RPC) |
| **VAD（语音活动检测）** | 自动识别用户说话开始/结束，无需按键 | `agent.py` Silero VAD插件 | [livekit/agents](https://github.com/livekit/agents) (`livekit-plugins-silero`) |

**LiveKit 官方仓库与本项目依赖映射：**

| 本项目使用包 | 版本 | 官方GitHub仓库 | 用途 |
|-------------|------|---------------|------|
| `livekit-server` | 自带二进制 | [livekit/livekit](https://github.com/livekit/livekit) | SFU媒体服务器 |
| `livekit-client` | ^2.19.1 | [livekit/client-sdk-js](https://github.com/livekit/client-sdk-js) | 前端浏览器SDK |
| `livekit-server-sdk` | ^2.15.4 | [livekit/server-sdk-js](https://github.com/livekit/server-sdk-js) | 后端Node.js SDK |
| `livekit-agents` | >=1.0.0 | [livekit/agents](https://github.com/livekit/agents) | Python Agent SDK |
| `livekit-plugins-silero` | >=1.0.0 | [livekit/agents](https://github.com/livekit/agents) | VAD插件 |

> 📖 完整的产品能力评估文档见 [docs/AICC-BYOA-产品能力评估文档.md](docs/AICC-BYOA-产品能力评估文档.md)

### 文本对话链路

```
用户输入 → 前端发送 → 后端路由 → Agent平台 → SSE流式回复 → 逐字显示
```

**关键特性：**
- SSE流式响应 — 回复逐字出现，无需等待完整响应
- 5个Agent平台适配 — FastGPT、Coze、Dify、阿里百炼、自定义OpenAI兼容
- 历史上下文 — 支持多轮连续对话

### 语音对话链路

```
用户说话 → LiveKit WebRTC → Python Agent → VAD检测 → MiMo ASR(语音→文字)
                                                    ↓
用户听到 ← LiveKit回传 ← MiMo TTS(文字→语音) ← Agent平台回复 ← 后端路由
```

**关键特性：**
- 实时字幕 — 语音通话同时显示文字（用户说/Agent说）
- 8种音色 — 4中文+4英文，男女各半
- VAD可调 — 灵敏度、最小语音时长、静音阈值均可实时调节
- 延迟可视化 — ASR/LLM/TTS各环节耗时实时展示

### 功能完成度

| 能力域 | 功能项 | 完成度 |
|--------|--------|--------|
| **文本对话** | SSE流式响应 | ✅ 100% |
| | 多Agent平台接入 | ✅ 100%（5个平台） |
| | 会话历史管理 | ✅ 100% |
| **语音通话** | WebRTC实时音频 | ✅ 100% |
| | 语音识别(ASR) | ✅ 100% |
| | 语音合成(TTS) | ✅ 100% |
| | 实时字幕 | ✅ 100% |
| | 多音色支持 | ✅ 100%（8种） |
| **监控** | 会话统计 | ✅ 100% |
| | 语音延迟监控 | ✅ 100%（ASR/LLM/TTS分段） |

### 适用场景评估

| 场景 | 适配度 | 说明 |
|------|--------|------|
| **客服Demo演示** | ⭐⭐⭐⭐⭐ | 完整的文本+语音体验，可直接演示 |
| **PoC验证** | ⭐⭐⭐⭐⭐ | 验证多Agent平台整合可行性 |
| **内部工具** | ⭐⭐⭐⭐ | 满足小团队内部使用 |
| **生产部署** | ⭐⭐⭐ | 需补充并发、监控、测试等能力 |

### 系统资源需求

| 组件 | 作用 | 默认端口 | 资源占用 |
|------|------|---------|---------|
| **AICC App** | 前端网页 + 后端API | 5173 | Node.js，~200MB内存 |
| **LiveKit Server** | 音视频传输服务器 | 7880 | Go二进制，~100MB内存 |
| **Redis** | LiveKit状态存储 | 6379 | ~50MB内存 |
| **Python Agent** | 语音处理（ASR/TTS/VAD） | 内部 | Python，~300MB内存 |
| **Token Server** | 配置管理+Token生成 | 3001 | Python，~50MB内存 |

**外部依赖：**
- **MiMo API** — 语音识别(ASR)+语音合成(TTS)，语音功能必须，按调用量计费
- **Agent平台** — AI对话能力（FastGPT/Coze/Dify等），核心功能必须

#### Token Server 功能说明

Token Server 是语音模式的**配置中心和控制面板**，为前端提供以下核心能力：

| 功能 | API 端点 | 产品价值 |
|------|----------|----------|
| **LiveKit 连接令牌** | `GET /api/token` | 前端获取 WebRTC 连接凭证，实现一键加入语音房间 |
| **音色切换** | `POST /api/voice` | 8种音色实时切换（冰糖/茉莉/苏打/白桦/Mia/Chloe/Milo/Dean），覆盖中英文、男女声 |
| **VAD 参数调节** | `POST /api/vad` | 灵敏度、最小语音时长、静音阈值实时调整，适配不同网络环境 |
| **LLM 配置** | `POST /api/llm` | 思维链开关控制，平衡响应质量与速度 |
| **Agent 进程管理** | 自动触发 | 切换配置后自动重启语音 Agent，用户无感知生效 |

#### LiveKit 鉴权机制

LiveKit 采用 **JWT (JSON Web Token)** 鉴权，通过 API Key + API Secret 签发访问令牌：

```
前端请求 Token → Token Server 使用 Key/Secret 签名 → 前端携带 Token 连接 LiveKit
```

**三端配置一致性要求**（必须保持同步）：

| 配置位置 | API Key | API Secret |
|----------|---------|------------|
| `livekit/livekit.yaml` | `devkey` | `secretsecretsecretsecret1234` |
| `app/.env` | `LIVEKIT_API_KEY` | `LIVEKIT_API_SECRET` |
| `livekit/.env` | `LIVEKIT_API_KEY` | `LIVEKIT_API_SECRET` |

**权限粒度控制**：JWT Token 可精细控制用户权限（加入房间、发布音视频、订阅轨道、发布数据通道），满足不同场景的访问控制需求。

> ⚠️ 当前为开发环境默认配置，**生产部署务必更换为随机生成的强密钥**。

> 📖 详细的产品能力评估文档见 [docs/AICC-BYOA-产品能力评估文档.md](docs/AICC-BYOA-产品能力评估文档.md)

---

## 给新接手者 / AI 编程智能体的上手指南

如果你是第一次拿到这个项目（无论你是人还是 AI），按顺序做完下面四步就能跑起来。

### 第一步：安装前提环境

你的电脑需要装这两个东西（项目自带 Redis 和 LiveKit 二进制，不需要装它们）：

| 软件 | 检查命令 | 安装方式 |
|------|---------|---------|
| **Node.js** ≥ 18 | `node --version` | `apt install nodejs` / `brew install node` / [官网下载](https://nodejs.org) |
| **Python** ≥ 3.10（仅语音模式需要） | `python3 --version` | 系统自带或 `apt install python3` |

> npm 随 Node.js 一起安装，不需要单独装。

#### ⚠️ 平台兼容性说明

项目开发环境为 **Linux**，若你在 Windows 上运行，需注意以下几点：

| 组件 | Linux | Windows |
|------|-------|---------|
| `tools/redis-server` | ✅ 直接运行 | ❌ 不可用（Linux 二进制） |
| `tools/livekit-server` | ✅ 直接运行 | ❌ 不可用（Linux 二进制） |
| `start.sh` / `stop.sh` | ✅ `bash` 直接执行 | ⚠️ 需 Git Bash 或 WSL |
| Python `.venv/bin/` | ✅ | ⚠️ Windows 下路径为 `.venv/Scripts/` |

**Windows 用户推荐方案：用 Docker 替代本地二进制**

```bash
# 1. 安装 Docker Desktop（https://www.docker.com/products/docker-desktop）
# 2. 启动 LiveKit + Redis（替代 tools/ 下的 Linux 二进制）
docker compose up -d

# 3. 手动启动 AICC App（在 Git Bash 或 WSL 中）
cd app
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run dev

# 4. 语音模式（可选，需 Python ≥ 3.10）
cd ../livekit
python3 -m venv .venv
.venv/Scripts/pip install livekit-agents python-dotenv aiohttp   # Windows
cp .env.example .env
# 编辑 .env 填入 MIMOAPIKEY
.venv/Scripts/python src/token_server.py &    # 启动 Token Server
.venv/Scripts/python -m src.agent &           # 启动 Voice Agent
```

> 项目自带的 `docker-compose.yml` 已配置好 LiveKit + Redis，开箱即用。App 本身（Node.js + Python）跨平台，无需 Docker。

### 第二步：配置环境变量

`start.sh` 会自动从 `.example` 模板复制缺失的 `.env` 文件，但你仍需检查关键配置：

**`app/.env`** — 核心配置，`start.sh` 自动复制后**无需手动修改**即可运行文本对话。Demo 场景保持默认值即可。

**`livekit/.env`** — 语音模式专属，**如不需要语音功能可跳过此步**。需要语音则必须填入 MiMo API Key：

```bash
cd livekit
cp .env.example .env
# 编辑 .env，将 MIMOAPIKEY 改为真实值（从 https://token-plan-cn.xiaomimimo.com 获取）
# MIMOAPIKEY=tp-xxxxxxxx...
cd ..
```

> 📌 **Agent 平台的 API Key 在 Web 页面配置**，不需要写在 `.env` 中。详见第四步。

### 第三步：一键启动

```bash
cd "AICC BYOA"
./start.sh
```

`start.sh` 会自动完成：
1. 启动 **Redis**（`:6379`）— 使用项目自带的 `tools/redis-server`
2. 启动 **LiveKit**（`:7880`）— 使用项目自带的 `tools/livekit-server`
3. 安装 npm 依赖 + 初始化数据库（首次）
4. 启动 **AICC App**（`:5173`）— 前端 + 后端一体
5. 启动 **Python Voice Agent**（如果 `livekit/.venv` 存在）

浏览器打开 **http://localhost:5173**，看到首页就说明启动成功了。

停止所有服务：
```bash
./stop.sh
```

### 第四步：配置 Agent（实现真正的 AI 对话）

启动后可以打开页面，但要让 AI 真正回复你，需要配一个 Agent：

1. 打开 http://localhost:5173 → 点击顶部 **Config** 进入配置页
2. 点击 **+ 添加 Agent 角色**
3. 选择平台（推荐 **FastGPT** 上手最快）
4. 填入 API Key 和必填参数
5. 点击 **连接测试** 确认连通
6. 勾选渠道（文本/语音）→ 点击 **生成二维码**
7. 扫码或点击链接进入 Demo 页，开始对话

> 没有 Agent 平台账号？可以先用 FastGPT 免费版：[cloud.fastgpt.cn](https://cloud.fastgpt.cn)

---

## 常见问题

### start.sh 报错 "需要 Node.js"

说明没装 Node.js，按第一步的表格安装。

### 页面打开了但对话没反应

检查 `app/.env` 是否配置了 Agent 平台的 API Key。如果是 FastGPT，确保 `FASTGPT_BASE_URL` 正确。

### 语音模式点呼叫没反应

语音模式需要额外两步：

```bash
# 1. 创建 Python 虚拟环境（只需一次）
cd livekit
python3 -m venv .venv
source .venv/bin/activate
pip install livekit-agents python-dotenv aiohttp

# 2. 配置 MiMo API Key
cp .env.example .env
# 编辑 .env，填入真实的 MIMOAPIKEY

# 3. 重新 start.sh
cd .. && ./start.sh
```

### 端口被占用

```bash
# 查看谁占用了端口
ss -tlnp | grep -E "5173|7880|6379"

# 强制清理
./stop.sh
```

### 想完全重新初始化

```bash
rm -rf app/node_modules app/data app/logs .pids livekit/logs
./start.sh
```

### 语音通话延迟优化

语音通话链路延迟 = ASR(语音识别) + LLM(Agent回复) + TTS(语音合成)，三段串行。
核心用户感知指标为 **TTFA (Time to First Audio)**：从用户说完话到 AI 播放出第一个字的时间。

```
TTFA = ASR耗时 + LLM首句耗时 + TTS首包耗时
```

**TTFA 质量评估标准：**

| 等级 | TTFA | 用户体验 |
|------|------|----------|
| 🟢 优秀 | < 300ms | 几乎无感知延迟 |
| 🔵 良好 | 300-500ms | 体验良好 |
| 🟡 可接受 | 500-800ms | 轻微停顿 |
| 🔴 需优化 | ≥ 800ms | 体验明显下降 |

**实测数据（来自数据库 AgentCall 表）：**

| 用户消息 | Agent回复长度 | LLM 响应时间 |
|---------|-------------|-------------|
| 为你好 | 56字 | 1525ms |
| 好的呀，你叫吧 | 62字 | 1581ms |
| 介绍一下新龙 | 110字 | 1828ms |
| 好的，你介绍一下 | 160字 | 2422ms |

以上仅为 LLM 段耗时（FastGPT API 调用），不含 ASR 和 TTS。

**已完成的三阶段优化：**

| 阶段 | 优化内容 | 效果 |
|------|---------|------|
| **Phase 1** | LLM 流式返回 → 逐句 TTS（不等完整回复） | 感知延迟 ↓48%（~2500ms → ~1300ms） |
| **Phase 2** | TTS 真流式合成（MiMo v2.5 SSE PCM16） | TTS 首字节 1-2s → 300-500ms |
| **Phase 3** | 连接复用 + 延迟持久化 + TTFA 指标体系 | 全链路可观测，数据重启不丢失 |

**改造前后管线对比：**

```
改造前（批处理）：
  ASR 500ms → LLM等待完整回复1500ms → TTS全量合成500ms → 听到声音 ≈ 2500ms

改造后（流式）：
  ASR 500ms → LLM首句300ms → TTS首包300ms → 听到声音 ≈ 1100ms (↓56%)
```

详见 `CHANGELOG.md`。

---

## 给 AI 编程智能体的额外说明

如果你是一个 AI 编程助手（Claude Code、Cursor、Copilot 等），在接手这个项目时请注意：

### 入口文档

- **`CLAUDE.md`** — 项目的完整技术文档。包含架构、文件映射、开发命令、已知限制。**任何修改前先读这个文件。**
- **`CHANGELOG.md`** — Bug 修复记录与经验沉淀。遇到 TTS 无声、语音延迟、Agent 进程冲突等问题时先查这里。

### 项目特点

- `app/` 是唯一代码目录。前端（React + Vite）和后端（Express）**合并在同一个 Vite dev server** 里，端口 `5173`。
- Express 通过 `vite.config.ts` 的 `configureServer` 挂载为 Vite 中间件，**没有 proxy、没有独立端口**。
- `app/server/package.json` 设置了 `{"type": "commonjs"}`，让 CommonJS 后端代码和 ESM 前端代码在同一个 `app/` 目录下共存。
- 语音链路涉及三个进程：LiveKit Server（Go 二进制）→ Python Voice Agent → Node 后端。`start.sh` 按依赖顺序启动它们。
- `tools/` 目录下的 `livekit-server` 和 `redis-server` 是 Linux amd64 二进制，**不要提交到 git**（已在 `.gitignore` 中排除）。

### 开发命令

全部在 `app/` 下执行：

```bash
cd app
npm install           # 安装依赖
npm run dev           # 启动开发服务器（Vite + Express 一体）
npm run build         # TypeScript 检查 + 构建
npm run lint          # ESLint
npx prisma generate   # 数据库 schema 变更后重新生成 client
npx prisma migrate dev --name <name>  # 数据库迁移
npm run db:seed       # 填充默认意图识别数据
```

### 关键文件速查

| 你要改什么 | 去哪个文件 |
|-----------|-----------|
| 页面 UI | `app/src/pages/*.tsx` |
| 后端 API | `app/server/routes/*.js` |
| Agent 调度逻辑 | `app/server/services/engine.js` |
| 数据库结构 | `app/prisma/schema.prisma` |
| Agent 平台对接 | `app/server/services/platforms/*.js` |
| 前端 API 调用 | `app/src/services/api.ts` |
| 环境变量 | `app/.env` |
| 语音 Agent | `livekit/src/agent.py` |

---

## 项目结构

```
AICC BYOA/
├── app/                       # React 19 + Vite + Express（唯一代码目录）
│   ├── src/                   # 前端源码
│   │   ├── pages/             # Home / Config / MobileDemo / Monitor
│   │   ├── components/        # UI 组件
│   │   ├── hooks/             # useLiveKitVoice 等
│   │   └── services/api.ts    # 后端 API 客户端
│   ├── server/                # Express 后端（CommonJS）
│   │   ├── server.js          # 入口
│   │   ├── services/          # engine / db / auth / voice / platforms
│   │   ├── routes/            # API 路由
│   │   └── middleware/        # 错误处理 / 校验 / 日志
│   ├── prisma/                # 数据库 Schema（SQLite）
│   ├── .env.example           # 环境变量模板
│   └── vite.config.ts         # Vite + Express 一体配置
├── livekit/                   # Python Voice Agent
│   ├── src/                   # agent.py / mimo_stt.py / mimo_tts.py / aicc_llm.py
│   ├── livekit.yaml           # LiveKit Server 配置
│   └── .env.example
├── tools/                     # 免安装二进制（LiveKit 50M + Redis 19M，不提交 git）
│   ├── livekit-server
│   └── redis-server
├── start.sh                   # 一键启动
├── stop.sh                    # 一键停止
└── CLAUDE.md                  # AI 编程助手必读文档
```

---

## 架构

```
┌──────────────────────────────────────────────────┐
│           前端 (React 19 + Vite + Express)          │
│   Config → 配置 Agent → 生成 QR                    │
│   MobileDemo → 文本(SSE) / 语音(LiveKit)           │
│   Monitor → 实时监控面板                            │
└──────────────────────┬───────────────────────────┘
                       │
┌──────────────────────▼───────────────────────────┐
│           LiveKit + Redis (本地原生运行)            │
│   WebRTC SFU → 音频传输 → Python Voice Agent       │
│   STT/TTS: MiMo API  |  LLM: AICC Backend 路由     │
└──────────────────────────────────────────────────┘
```

语音对话链路（流式管线）：

```
用户说话 → 浏览器 Mic → LiveKit WebRTC → Python Agent (MiMo ASR)
  → POST /api/v1/voice/chat/stream (SSE) → engine.js
    → Intent 识别 → 匹配 Agent → chatStream() 流式调用 FastGPT/Dify/Custom
  → SSE 逐句返回 → Python Agent 逐句 TTS → LiveKit → 浏览器扬声器
```

**流式管线（Phase 1+2）：** LLM 流式返回 → 按中文标点断句 → 逐句 `sess.say()` 播放。
第一句到达即开始 TTS 合成，不等完整回复。用户感知延迟从 ~2500ms 降至 ~1300ms。

---

## 环境变量

项目有两套环境变量文件，分别对应 AICC App（Node.js 前后端）和 Voice Agent（Python 语音代理）。首次启动时 `start.sh` 会自动从 `.example` 模板复制，但**用户需要在启动前提供第三方 API Key**。

> **模板文件：** `app/.env.example` / `livekit/.env.example`  
> **实际配置：** `app/.env` / `livekit/.env`（已加入 `.gitignore`，不会提交到仓库）

---

### app/.env — AICC App 主配置

`start.sh` 启动时若缺少 `app/.env`，会自动从 `app/.env.example` 复制。以下按类别说明：

#### 服务器基础

| 变量 | 默认值 | 必填 | 说明 |
|------|--------|------|------|
| `PORT` | `3000` | 否 | 后端端口。开发模式下 Vite 接管端口（固定 `5173`），此值仅在独立启动 Express 时生效 |
| `NODE_ENV` | `development` | 否 | 运行环境。`production` 时关闭详细错误栈 |
| `TZ` | `Asia/Shanghai` | 否 | 统一时区，影响日志时间戳和前端时间格式化 |

#### 数据库

| 变量 | 默认值 | 必填 | 说明 |
|------|--------|------|------|
| `DATABASE_URL` | `file:./data/db.sqlite` | 否 | SQLite 数据库文件路径。首次启动自动创建，无需用户干预 |

#### 安全

| 变量 | 默认值 | 必填 | 说明 |
|------|--------|------|------|
| `JWT_SECRET` | `aicc-demo-secret` | ⚠️ **生产必换** | JWT 签名密钥。Demo 场景使用默认值即可，生产部署务必更换为随机字符串 |

#### LiveKit 连接（语音模式基础设施）

| 变量 | 默认值 | 必填 | 说明 |
|------|--------|------|------|
| `LIVEKIT_HOST` | `http://localhost:7880` | 否 | LiveKit Server 地址。使用 `tools/livekit-server` 本地运行时保持不变 |
| `LIVEKIT_API_KEY` | `devkey` | 否 | LiveKit API Key。与 `livekit/livekit.yaml` 中 `keys` 配置一致 |
| `LIVEKIT_API_SECRET` | `secretsecretsecretsecret1234` | 否 | LiveKit API Secret。与 `livekit/livekit.yaml` 中配置一致 |
| `LIVEKIT_ROOM` | `aicc-demo-room` | 否 | LiveKit 房间名。需与语音端配置一致，多个项目同时运行时应设为不同值避免冲突 |

#### Redis（可选）

| 变量 | 默认值 | 必填 | 说明 |
|------|--------|------|------|
| `REDIS_URL` | 无（内存回退） | 否 | Redis 连接地址，格式 `redis://localhost:6379`。未配置时自动使用内存缓存，无需 Redis |

#### Agent 平台对接

| 变量 | 默认值 | 必填 | 说明 |
|------|--------|------|------|
| `FASTGPT_BASE_URL` | `https://cloud.fastgpt.cn/api` | 否 | FastGPT 平台 API 地址。使用公有云版本时保持不变，私有部署时改为自建地址 |

> 其他平台（Coze / Dify / 阿里百炼 / Custom OpenAI）的 API Key 和 Base URL 在 Web 配置页面上按 Agent 逐个填入，存入数据库，**不需要**在 `.env` 中配置。

#### Agent 对话行为

| 变量 | 默认值 | 必填 | 说明 |
|------|--------|------|------|
| `MAX_HISTORY_MESSAGES` | `20` | 否 | 每次调用 Agent 时携带的历史消息条数上限。值越大上下文越多，但 Token 消耗也越大 |
| `MOCK_FALLBACK_ENABLED` | `false` | 否 | Agent 调用失败时是否返回模拟回复。设为 `true` 可在无 API Key 时体验对话流程 |

#### 日志

| 变量 | 默认值 | 必填 | 说明 |
|------|--------|------|------|
| `LOG_LEVEL` | `info` | 否 | 日志级别。可选 `debug` / `info` / `warn` / `error` |
| `LOG_DIR` | `./logs` | 否 | 日志文件输出目录。日志文件自动轮转 |

#### 完整示例

```bash
# app/.env
PORT=3000
NODE_ENV=development
DATABASE_URL="file:./data/db.sqlite"
JWT_SECRET=aicc-demo-secret
TZ=Asia/Shanghai

# LiveKit
LIVEKIT_HOST=http://localhost:7880
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secretsecretsecretsecret1234
LIVEKIT_ROOM=aicc-demo-room

# Agent 平台
FASTGPT_BASE_URL=https://cloud.fastgpt.cn/api

# 可选
MAX_HISTORY_MESSAGES=20
MOCK_FALLBACK_ENABLED=false
LOG_LEVEL=info
LOG_DIR=./logs
```

---

### livekit/.env — 语音代理配置

语音模式需要 MiMo API Key。`start.sh` 启动时若缺少 `livekit/.env`，会自动从 `livekit/.env.example` 复制。

> ⚠️ **没有 MiMo API Key 仍可启动项目**，`start.sh` 会跳过 Voice Agent 和 Token Server，仅文本对话模式可用。

#### 必填（语音模式）

| 变量 | 默认值 | 说明 |
|------|--------|------|
| **`MIMOAPIKEY`** | 无 | **MiMo API Key**，语音 ASR/TTS 依赖此 Key。从 [MiMo Token Plan](https://token-plan-cn.xiaomimimo.com) 获取，格式 `tp-xxxxxxxx...` |

#### 可选（有默认值）

| 变量 | 默认值 | 必填 | 说明 |
|------|--------|------|------|
| `MIMO_BASE_URL` | `https://token-plan-cn.xiaomimimo.com/v1` | 否 | MiMo API 地址 |
| `LIVEKIT_URL` | `ws://localhost:7880` | 否 | LiveKit WebSocket 地址。需与 `app/.env` 中 `LIVEKIT_HOST` 指向同一服务 |
| `LIVEKIT_API_KEY` | `devkey` | 否 | 需与 `livekit/livekit.yaml` 和 `app/.env` 一致 |
| `LIVEKIT_API_SECRET` | `secretsecretsecretsecret1234` | 否 | 需与 `livekit/livekit.yaml` 和 `app/.env` 一致 |
| `AICC_BACKEND_URL` | `http://localhost:5173` | 否 | AICC App 后端地址。语音 Agent 将识别的文本 POST 到此地址进行意图识别和 Agent 调度 |
| `ROOM_NAME` | `aicc-demo-room` | 否 | LiveKit 房间名，需与 `app/.env` 中 `LIVEKIT_ROOM` 一致（或通过 `LIVEKIT_ROOM` 覆盖） |
| `LIVEKIT_ROOM` | `aicc-demo-room` | 否 | 同 `ROOM_NAME`，在 `app/server/services/voice-service.js` 中读取，两个变量应保持一致 |
| `TOKEN_SERVER_PORT` | `3001` | 否 | Token Server HTTP 端口，前端从此端口获取 LiveKit Token 和 VAD/语音配置 |

#### 完整示例

```bash
# livekit/.env
# 必填 — 从 https://token-plan-cn.xiaomimimo.com 获取
MIMOAPIKEY=tp-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# MiMo API
MIMO_BASE_URL=https://token-plan-cn.xiaomimimo.com/v1

# LiveKit（需与 app/.env 和 livekit/livekit.yaml 一致）
LIVEKIT_URL=ws://localhost:7880
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secretsecretsecretsecret1234

# AICC 后端
AICC_BACKEND_URL=http://localhost:5173

# 房间名（两端必须一致）
ROOM_NAME=aicc-demo-room
LIVEKIT_ROOM=aicc-demo-room

# Token Server
TOKEN_SERVER_PORT=3001
```

---

### 环境变量对照速查

启动前确认以下关键变量已正确设置：

| 检查项 | 位置 | 说明 |
|--------|------|------|
| `JWT_SECRET` 已更换 | `app/.env` | 生产部署务必修改默认值 |
| Agent API Key 已配置 | Web 配置页 | 在 `http://localhost:5173/#/config` 页面按 Agent 填入 |
| `MIMOAPIKEY` 已填写 | `livekit/.env` | 语音模式必填，否则语音功能不可用 |
| LiveKit Key/Secret 三端一致 | 三处 | `app/.env` / `livekit/.env` / `livekit/livekit.yaml` 中保持一致 |
| Room Name 两端一致 | 两处 | `app/.env` 的 `LIVEKIT_ROOM` = `livekit/.env` 的 `ROOM_NAME` |

---

## API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/v1/demo/config` | 保存 Agent 配置 |
| `POST` | `/api/v1/agent/chat` | SSE 流式对话 |
| `POST` | `/api/v1/channel/upgrade` | 渠道升级 |
| `GET` | `/api/v1/session/:id` | 获取会话历史 |
| `GET` | `/api/v1/agents/platforms` | 支持平台列表 |
| `GET` | `/api/v1/monitor/*` | 监控统计 |
| `POST` | `/api/v1/voice/start` | 语音通话 Token |
| `POST` | `/api/v1/voice/stop` | 停止语音通话 |
| `POST` | `/api/v1/voice/chat` | 语音对话桥接 |
| `GET` | `/health` | 健康检查 |

---

## Agent 平台

| 平台 | 必填字段 | 说明 |
|------|---------|------|
| FastGPT | API Key | Chat ID 用于多轮对话 |
| Coze | API Key、Bot ID | v3 异步 API |
| Dify | API Key | 支持自定义 Base URL |
| 阿里百炼 | API Key、应用ID | APP_ID 在 URL 路径中 |
| Custom | API Key、Base URL | OpenAI 兼容 `/chat/completions` |

---

## 技术栈

| 层 | 技术 |
|----|------|
| 前端 | React 19 + TypeScript + Vite + Tailwind CSS + Framer Motion |
| 后端 | Node.js + Express 5 + Prisma + SQLite |
| 实时通信 | LiveKit Server (WebRTC SFU) |
| 语音 AI | LiveKit Agents SDK (Python) + MiMo API (ASR/TTS) |
| 样式 | 暗色科幻主题 + GlassCard 组件 |
