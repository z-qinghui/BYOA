# CHANGELOG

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
