# CHANGELOG

## 2026-06-16 — 首字响应时长 (TTFA) 指标

### 指标定义

**TTFA (Time to First Audio)**：从用户说完话（VAD 静音）到 AI 播放出第一个字的时间。

```
TTFA = ASR耗时 + LLM首句耗时 + TTS首包耗时
```

### 质量评估标准

| 等级 | TTFA | 用户体验 |
|------|------|----------|
| 🟢 优秀 | < 300ms | 几乎无感知延迟 |
| 🔵 良好 | 300-500ms | 体验良好 |
| 🟡 可接受 | 500-800ms | 轻微停顿 |
| 🔴 需优化 | ≥ 800ms | 体验明显下降 |

### 改动

- `mimo_stt.py` — 记录 VAD 静音时间（`_vad_silence_time`）
- `agent.py` — 计算 `ttfa_ms` 并上报
- 全链路传递：voice.js → store → schema → monitor → 前端
- Monitor.tsx — TTFA 醒目卡片 + 质量等级 + 阈值图例
- 移除 `speech_to_first_audio_ms`（含说话时长，非标准指标），统一使用 TTFA

---

## 2026-06-16 — Phase 1+2: LLM 流式 → 逐句 TTS（语音管线流式化）

### 背景

语音管线此前是严格串行批处理：ASR 完成 → LLM 返回完整回复 → TTS 合成。
LLM 等待完整回复（~1500ms）期间 TTS 空转，用户感知延迟 ~2500ms。

### 改造内容

新增 LLM 流式 → 逐句 TTS 管线，LLM 返回第一句话就开始播放，不等完整回复。

**Node.js 端（5 个文件）：**
1. `platforms/base.js` — 新增 `chatStream()` 异步生成器接口（默认回退到 batch）
2. `platforms/custom.js` — OpenAI SSE 流式实现（`stream: true` + SSE 解析）
3. `platforms/fastgpt.js` — FastGPT SSE 流式实现（OpenAI 兼容格式）
4. `platforms/dify.js` — Dify SSE 流式实现（`response_mode: streaming` + 事件解析）
5. `services/engine.js` — 新增 `orchestrateStream()` 生成器（流式编排 + DB 日志）
6. `routes/voice.js` — 新增 `POST /api/v1/voice/chat/stream` SSE 端点

**Python 端（2 个文件）：**
7. `aicc_llm.py` — 新增 `chat_stream()` 方法：SSE 解析 + 按中文标点断句逐句 yield
8. `agent.py` — `_handle_user_speech` 改造：流式 LLM → 逐句 `sess.say()` → 逐句播放

### 延迟改善

```
改造前：用户开口 → ASR 500ms → LLM等待1500ms → TTS首包500ms → 听到声音 ≈ 2500ms
改造后：用户开口 → ASR 500ms → LLM首句300ms → TTS首包500ms → 听到声音 ≈ 1300ms (↓48%)
```

### 管线架构变化

```
改造前（批处理）：
  LLM ──[等待完整回复]──→ sess.say(全文) ──→ TTS合成 ──→ 播放

改造后（流式）：
  LLM ──[第1句到达]──→ sess.say(第1句) ──→ TTS合成 ──→ 播放
       ──[第2句到达]──→ sess.say(第2句) ──→ TTS合成 ──→ 播放
       ──[第3句到达]──→ sess.say(第3句) ──→ TTS合成 ──→ 播放
```

### 支持的平台

| 平台 | 流式 | SSE 格式 |
|------|------|----------|
| Custom (OpenAI兼容) | ✅ | `data: {"choices":[{"delta":{"content":"..."}}]}` |
| FastGPT | ✅ | OpenAI 兼容 |
| Dify | ✅ | `data: {"event":"message","answer":"..."}` |
| Coze | ❌ | 待 Phase 3 |
| 阿里百炼 | ❌ | 待后续 |

---

## 2026-06-16 — 用户感知延迟：开口说话到听到回复

### 背景

用户关心的核心指标：**从开口说话到开始听到回复** 的总时间。此前 TTS 拆分为
`api_ms` + `playout_ms`，播放耗时不反映性能，缺少首包延迟和用户感知延迟。

### 改造内容

1. **去掉** `tts_playout_ms`（播放耗时，取决于音频长度，非性能指标）
2. **新增** `tts_first_chunk_ms`（TTS 首包延迟，用户开始听到声音的关键指标）
3. **新增** `speech_to_first_audio_ms`（用户感知延迟：开口说话 → 开始听到回复）

全链路 12 个文件：`mimo_stt.py`(speech_start) → `agent.py`(计算) → `voice.js` / `store` / `schema` / `monitor` → 前端 `api.ts` / `useLiveKitVoice` / `Monitor.tsx` / `MobileDemo.tsx`

### 管线架构

```
当前：严格串行（每阶段等完成才进入下一阶段）
用户开口 → VAD静音 → ASR处理完整音频 → LLM返回完整回复 → TTS合成 → 听到回复

用户感知延迟 = ASR耗时 + LLM耗时 + TTS首包耗时
```

### Monitor 页面效果

```
┌─────────────────────────────────────┐
│         用户感知延迟 1646ms          │
│  ASR 449 + LLM 696 + TTS首包 497    │
├──────┐ ┌──────┐ ┌──────┐ ┌──────┐  │
│ ASR  │ │ LLM  │ │ TTS  │ │ 总计 │  │
└──────┘ └──────┘ └──────┘ └──────┘  │
└─────────────────────────────────────┘
```

---

## 2026-06-16 — 语音延迟数据持久化

### 背景

语音延迟数据（ASR/LLM/TTS 分段耗时）此前仅存在 `voice-latency-store.js` 的内存环形缓冲区中，
进程重启即丢失。Monitor 页面重启后无法查看历史延迟数据。

### 改造内容

1. **`app/prisma/schema.prisma` — AgentCall 新增字段**：`sttTimeMs`、`llmTimeMs`、`ttsTimeMs`、
   `ttsApiMs`、`ttsPlayoutMs`、`totalTimeMs`，默认值 0
2. **`voice-latency-store.js` — write-through 持久化**：`addEntry()` 写入内存缓冲区的同时，
   异步通过 Prisma 更新对应 AgentCall 记录（用 `agentCallId` 匹配）
3. **`monitor.js` — 双源读取**：优先读内存（当前 session），回退到 AgentCall 持久化字段（重启后）

### 数据流

```
Python agent → POST /api/v1/voice/latency → voice-latency-store.addEntry()
                                              ├─ 内存缓冲区（快速读取）
                                              └─ AgentCall 表（持久化）
Monitor 页面 ← GET /api/v1/monitor/voice-latency ← 内存优先，AgentCall 回退
```

---

## 2026-06-16 — TTS 流式合成改造（MiMo v2.5 Streaming）

### 背景

MiMo v2.5 TTS 已支持流式输出（SSE 逐 chunk 返回 PCM16 音频），当前实现为伪流式
（全量等待），首字节延迟过高。本次改造将 TTS 从"全量等待"升级为"边合成边播放"。

### TTS 延迟根因分析

从数据库 `AgentCall` 表统计，voice 通道 LLM 响应时间（不含 STT+TTS）：

| 用户消息 | 回复长度 | 响应时间 |
|---------|---------|---------|
| 为你好 | 56字 | 1525ms |
| 好的呀，你叫吧 | 62字 | 1581ms |
| 介绍一下新龙 | 110字 | 1828ms |
| 好的，你介绍一下 | 160字 | 2422ms |

TTS 延迟因素（除文本长度外）：
1. **伪流式**：`SynthesizeStream._run()` 积累全部文本后一次 HTTP 请求，等完整 WAV 返回才播放
2. **无连接复用**：每次 `aiohttp.ClientSession()` 新建 TCP+TLS 连接
3. **WAV+Base64 编码开销**：base64 膨胀 33% + WAV 头解析 + 多声道→单声道转换
4. **串行播放**：前一句 TTS 播完才开始下一句合成

### 改造内容

1. **`mimo_tts.py` — `SynthesizeStream._run()`**：改为按 `_FlushSentinel`（句子边界）分句，
   每句独立发起流式 TTS 请求（`stream: true, audio.format: "pcm16"`），SSE 逐 chunk
   接收 base64 PCM16 并推送
2. **`mimo_tts.py` — 响应字段适配**：流式用 `choices[0].delta.audio.chunk`（PCM16），
   非流式用 `choices[0].message.audio.data`（WAV），两套解析逻辑并存
3. **`mimo_tts.py` — 连接复用**：TTS 类级别维护 `aiohttp.ClientSession`，避免每次合成重建连接
4. **`mimo_tts.py` — 跳过 WAV 转换**：流式接口返回 raw PCM16，无需 WAV 头解析和声道转换
5. **`agent.py` — TTS 实例清理**：agent 关闭时正确关闭 HTTP session

### 预期收益

| 指标 | 改造前 | 改造后 |
|------|--------|--------|
| TTS 首字节延迟 | 1-2s | 300-500ms |
| 多句回复总延迟 | N句串行累加 | 流水线重叠 |
| 连接开销 | 每次 50-100ms | 长连接复用 |

### 参考

- MiMo v2.5 TTS 流式文档：https://mimo.mi.com/docs/zh-CN/quick-start/usage-guide/audio/speech-synthesis-v2.5
- 实测 API 格式：`POST /v1/chat/completions`，`stream: true`，`audio.format: "pcm16"`，
  响应 SSE 中 `choices[0].delta.audio.data` 为 base64 **raw PCM16**（非 WAV！无头部），
  首行为元数据行（`audio: null` + `final_text_preview`）需跳过。
  验证方法：base64 解码首 chunk，首字节为 0x00（静音），非 RIFF 头

---

## 2026-06-05 — TTS 语音合成修复与全链路耗时优化

### 1. TTS 完全无声（核心根因）

**症状：** LLM 返回文本后，TTS API 从未被调用（`_run()` 不出现在日志中），`wait_for_playout()` 15 秒超时。

**根因：** SDK 内部管线和我们自定义 `on_user_transcribed` 双重处理同一句语音，产生两个并行的 speech。

AgentSession 内置 LLM（`AiccLLM.chat()`）→ `generate_reply()` → `_schedule_speech(speech_A)` 先入 `_scheduling_task` 队列。自定义 `on_user_transcribed` → `chat_text()` → `sess.say()` → `_schedule_speech(speech_B)` 后入队。`_scheduling_task` 顺序处理，speech_A 永远等不到 generation 完成，speech_B 被阻塞。

**修复：** `livekit/src/agent.py:235-252` `create_session()` 中 `llm=None`，禁止 SDK 内部管线产生 reply speech。

---

### 2. TTS 句分割 → 串行 API 调用

**症状：** LLM 回复含多句时，TTS API 被串行调用 N 次（每句一次），累计耗时是各次相加。

**根因：** SDK `livekit/agents/voice/agent.py:499-503` 检测到 TTS `streaming=False` 时，自动包裹 `StreamAdapter` + blingfire 句分割器，逐句调用 `synthesize()`。

**修复：** `livekit/src/mimo_tts.py`
- 设置 `TTSCapabilities(streaming=True)` — 阻止 SDK 包裹 StreamAdapter
- `SynthesizeStream._run()` 改为收集所有文本后一次 `_synthesize_chunk()` API 调用
- `output_emitter.initialize(stream=False)` — 非流式帧协议（一次 push 所有 PCM，不需 `start_segment/end_segment`）

---

### 3. Playout 超时

**症状：** 长回复（100+ 字）TTS 合成 15-20 秒音频，15 秒超时截断播放。

**修复：** `livekit/src/agent.py:513` — 超时从 `15.0` 秒改为 `25.0` 秒。

---

### 4. Agent 防重复启动

**症状：** 多次启动导致多个 agent 进程并存，房间参与者混乱。

**修复：** `livekit/src/agent.py` — PID 文件 `/tmp/mimo-agent.pid`，启动时检查已有进程则拒绝。

---

### 5. 房间名冲突

**症状：** 另一个 LiveKit 项目共用 `demo-room`，僵尸参与者干扰 TTS。

**修复：** 房间名统一为 `aicc-demo-room`，涉及 `.env`、`agent.py`、`voice-service.js`。
