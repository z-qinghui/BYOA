# AICC BYOA 跨渠道多Agent协同系统

> AICC (Artificial Intelligence Contact Center) BYOA (Bring Your Own Agent) — 支持文本/语音/视频多渠道协同，多Agent并行调度的智能联络中心演示系统。

---

## 项目概述

本系统演示AICC的核心架构：用户通过H5文本/语音/视频任一渠道发起对话，后端意图识别引擎自动分解任务并并行调度多个Agent（售前/售后/技术支持），结果合并后流式返回给用户。支持渠道无缝升级（文本→语音→视频）。

**前端风格**：参考 LiveKit (深色科技) + Vapi (产品清晰度)

---

## 技术架构

```
+--------------------------------------------------+
| 体验感知层 (H5)                                   |
|  +----------+  +----------+  +----------+       |
|  |  文本    |  |  语音    |  |  视频    |       |
|  | 对话    |  | 通话    |  | 通话    |       |
|  +----------+  +----------+  +----------+       |
+-----------+-------------+------------------------+
            | Channel Router |
+-----------v-------------+------------------------+
| Agent Native 层 (Node.js Backend)                |
|  +--------------------------------------------+ |
|  | 意图识别 (Intent) → 任务分解 (Decompose)   | |
|  |  → 并行调度 (Parallel) → 结果合并 (Merge)  | |
|  +--------------------------------------------+ |
|  BYOA Gateway: Coze / Dify / 百炼 / FastGPT   |
+--------------------------------------------------+
```

---

## 项目结构

```
aicc-byoa/
├── frontend/ (React + TypeScript + Vite)
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.tsx        # 导航栏
│   │   │   ├── Footer.tsx        # 页脚
│   │   │   ├── Layout.tsx        # 页面布局
│   │   │   └── home/
│   │   │       └── ArchitectureScene.tsx  # 三层架构图(CSS)
│   │   ├── pages/
│   │   │   ├── Home.tsx          # 首页 (Hero + 架构 + 能力)
│   │   │   ├── Config.tsx        # PC配置页 (Agent + 渠道 + QR)
│   │   │   ├── MobileDemo.tsx    # H5演示 (文本/语音/视频)
│   │   │   └── Monitor.tsx       # 监控面板 (占位)
│   │   ├── services/
│   │   │   └── api.ts            # 后端API客户端
│   │   ├── App.tsx               # 路由配置
│   │   └── main.tsx              # 入口
│   ├── dist/                     # 构建产物
│   └── package.json
│
├── backend/ (Node.js + Express)
│   ├── src/
│   │   ├── db.js                 # 内存数据库(JSON持久化)
│   │   ├── engine.js             # 意图识别 + Agent调度
│   │   ├── auth.js               # JWT鉴权 + Token管理
│   │   ├── server.js             # Express主入口 + WebSocket
│   │   └── routes/
│   │       ├── config.js         # 配置管理API
│   │       ├── chat.js           # SSE流式对话API
│   │       └── rtc.js            # Agora RTC Token API
│   ├── data/                     # 数据持久化目录
│   └── package.json
│
└── CHANGELOG.md                  # 问题修复记录
```

---

## 前端页面

| 页面 | 路由 | 说明 |
|------|------|------|
| 首页 | `/` | Hero + 架构图 + 能力卡片 |
| 配置页 | `/#/config` | Agent配置(平台/API Key) + 渠道选择 + 二维码生成 |
| 演示页 | `/#/demo` | H5体验端(文本/语音/视频三模式切换) |
| 监控页 | `/#/monitor` | Agent状态监控(占位) |

---

## 后端API

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/v1/demo/config` | 保存配置，生成QR会话 |
| `POST` | `/api/v1/agent/chat` | **SSE流式对话** — 意图识别→Agent调度→结果合并 |
| `POST` | `/api/v1/channel/upgrade` | 渠道升级(text→voice/video) |
| `GET` | `/api/v1/agents/platforms` | 获取支持的Agent平台列表 |
| `GET` | `/api/v1/rtc/token` | 生成Agora RTC Token |
| `GET` | `/api/v1/session/:id` | 获取会话状态和消息历史 |
| `WS` | `/ws?sid=` | WebSocket实时通信 |
| `GET` | `/health` | 健康检查 |

---

## 快速开始

### 1. 安装依赖

```bash
# 前端
cd frontend
npm install

# 后端
cd backend
npm install
```

### 2. 配置环境变量

```bash
# backend/.env
PORT=3001
FASTGPT_BASE_URL=https://your-fastgpt-instance.com/api
AGORA_APP_ID=your_agora_app_id
```

### 3. 启动开发

```bash
# 启动后端
cd backend && node src/server.js

# 启动前端(新终端)
cd frontend && npm run dev
```

前端默认在 http://localhost:5173，后端在 http://localhost:3001

### 4. 生产部署

```bash
# 构建前端
cd frontend && npm run build

# 复制构建产物到后端public目录
cp -r frontend/dist/* backend/public/

# 启动(后端同时服务API和静态文件)
cd backend && node src/server.js
```

---

## Agent平台配置

| 平台 | 环境变量 | 默认地址 |
|------|----------|----------|
| FastGPT | `FASTGPT_BASE_URL` | `https://fastgpt.run/api` |
| Coze | (前端配置) | - |
| Dify | (前端配置) | - |
| 阿里百炼 | (前端配置) | - |

**FastGPT对接说明**：
- 在配置页选择FastGPT平台，填入Agent ID和API Key
- 后端通过 `POST {FASTGPT_BASE}/v1/chat/completions` 调用
- Header: `Authorization: Bearer {apiKey}`
- 如果API调用失败自动降级为模拟回复

---

## 核心数据流

```
1. 配置页添加Agent → 点击"连接测试" → 点击"保存"
2. 点击"生成二维码" → 后端创建Session → 返回QR链接
3. 扫码/访问 /#/demo?sid=xxx 进入移动端Demo
4. 用户发送消息 → 后端SSE流式返回:
   intent分析 → 任务分解 → Agent并行调用 → 结果合并 → 逐字推送
```

---

## 已接入模型

| 模型 | 类型 | 状态 |
|------|------|------|
| FastGPT | 外部Agent平台 | ✅ 已对接(需确认部署地址) |
| Coze | 外部Agent平台 | ⏳ 待接入 |
| Dify | 外部Agent平台 | ⏳ 待接入 |
| 阿里百炼 | 外部Agent平台 | ⏳ 待接入 |

---

## 已知限制

1. 当前使用**内存数据库** + JSON文件持久化，重启后数据保留但并发有限
2. FastGPT API调用依赖网络连通性，当前环境需确认部署地址
3. Agora RTC / Easemob IM 为Token生成接口，真实音视频需SDK集成
4. 监控面板为占位页面，完整实现需实时数据推送

---

## 技术栈

**前端**: React 19 + TypeScript + Vite + Tailwind CSS + shadcn/ui + Framer Motion
**后端**: Node.js + Express + WebSocket (ws) + 内存DB(JSON持久化)
**部署**: 静态文件部署(前端) + Node.js服务(后端)
