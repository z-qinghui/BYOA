"""
Custom LiveKit Agents LLM plugin that routes conversations through the
AICC backend engine.js instead of using its own LLM directly.

This ensures:
- Intent recognition → configured Agent routing (FastGPT/Coze/Dify/Custom)
- Session-level context sharing with text chat
- The user hears responses from THEIR configured agent, not MiMo's built-in LLM
"""

import logging
import re
import time
from dataclasses import dataclass, field
from typing import Optional, AsyncIterator

import aiohttp

logger = logging.getLogger("aicc-llm")

# Chinese sentence-ending punctuation for streaming sentence boundary detection
_SENTENCE_ENDINGS = re.compile(r'[。！？~\n]')

# Timing: LLM first token latency (request sent → first content chunk received)
_last_llm_first_token_ms = 0


def get_last_llm_first_token_ms() -> int:
    return _last_llm_first_token_ms


@dataclass
class AiccLLMResponse:
    """Minimal LLMResponse-compatible object for LiveKit Agents SDK."""
    content: str = ""
    tool_calls: list = field(default_factory=list)
    agent_call_id: str = ""
    agent_name: str = ""


class AiccLLM:
    """
    Drop-in replacement for openai.LLM that calls the AICC backend.

    Usage:
        llm = AiccLLM(
            api_url="http://localhost:3000",
            session_id="sid_xxx",
        )
        session = AgentSession(..., llm=llm, ...)
    """

    def __init__(self, api_url: str = "http://localhost:5173", session_id: str = ""):
        self._api_url = api_url.rstrip("/")
        self._session_id = session_id
        self._agent_call_id = ''
        self._agent_name = ''

    def set_session_id(self, session_id: str):
        """Update the session ID for subsequent calls."""
        self._session_id = session_id

    async def chat(
        self,
        *,
        chat_ctx=None,
        fnc_ctx=None,
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
        extra_body: Optional[dict] = None,
    ) -> AiccLLMResponse:
        """
        Called by LiveKit Agents SDK when it needs an LLM response.

        Extracts the latest user message from chat_ctx, sends it to the
        AICC backend's /api/v1/voice/chat endpoint, and returns the
        configured agent's reply.
        """
        # Extract the latest user message
        user_text = ""
        if chat_ctx and hasattr(chat_ctx, "messages"):
            for msg in reversed(chat_ctx.messages):
                role = getattr(msg, "role", "")
                if role == "user":
                    user_text = getattr(msg, "content", "") or ""
                    if isinstance(user_text, list):
                        # content may be a list of ContentParts
                        parts = []
                        for part in user_text:
                            if isinstance(part, str):
                                parts.append(part)
                            elif isinstance(part, dict):
                                parts.append(part.get("text", "") or str(part))
                            else:
                                parts.append(str(part))
                        user_text = "".join(parts)
                    break

        if not user_text:
            logger.warning("AiccLLM: no user message found in chat context")
            return AiccLLMResponse(content="抱歉，我没有听清楚，请再说一遍。")

        if not self._session_id:
            logger.warning("AiccLLM: no session_id set, using demo fallback")
            return AiccLLMResponse(content="语音服务正在初始化，请稍后再试。")

        logger.info("AiccLLM: sending to AICC backend → %s", user_text[:80])

        try:
            async with aiohttp.ClientSession() as session:
                async with session.post(
                    f"{self._api_url}/api/v1/voice/chat",
                    json={"session_id": self._session_id, "text": user_text},
                    timeout=aiohttp.ClientTimeout(total=15),
                ) as resp:
                    if resp.status != 200:
                        error_text = await resp.text()
                        logger.error("AICC backend returned %s: %s", resp.status, error_text)
                        return AiccLLMResponse(
                            content="客服系统暂时繁忙，请稍后再试。"
                        )

                    data = await resp.json()
                    reply = data.get("reply", "")
                    agent_name = data.get("agentName", "")

                    logger.info(
                        "AiccLLM: got reply from %s → %s",
                        agent_name or "unknown",
                        reply[:80],
                    )

                    return AiccLLMResponse(content=reply, agent_name=agent_name)

        except aiohttp.ClientConnectorError as e:
            logger.error("AiccLLM: cannot reach AICC backend at %s → %s", self._api_url, e)
            return AiccLLMResponse(content="语音服务连接失败，请检查网络后重试。")
        except aiohttp.ServerTimeoutError as e:
            logger.error("AiccLLM: AICC backend timed out → %s", e)
            return AiccLLMResponse(content="语音服务响应超时，请稍后重试。")
        except aiohttp.ClientError as e:
            logger.error("AiccLLM: connection failed (%s) → %s", type(e).__name__, e)
            return AiccLLMResponse(content="语音服务连接失败，请检查网络后重试。")
        except Exception as e:
            logger.error("AiccLLM: unexpected error → %s", e)
            return AiccLLMResponse(content="抱歉，处理您的请求时出现了错误。")

    async def chat_text(self, text: str) -> AiccLLMResponse:
        """Direct text-to-LLM call — bypasses chat_ctx extraction.

        Used when the AgentSession speech pipeline fails (e.g., slow STT
        exceeding INTERRUPTION_TIMEOUT) and we need to call the LLM directly.
        """
        if not text:
            logger.warning("AiccLLM.chat_text: empty text")
            return AiccLLMResponse(content="抱歉，我没有听清楚，请再说一遍。")

        if not self._session_id:
            logger.warning("AiccLLM.chat_text: no session_id set")
            return AiccLLMResponse(content="语音服务正在初始化，请稍后再试。")

        logger.info("AiccLLM (direct): sending to AICC backend → %s", text[:80])

        try:
            async with aiohttp.ClientSession() as session:
                async with session.post(
                    f"{self._api_url}/api/v1/voice/chat",
                    json={"session_id": self._session_id, "text": text},
                    timeout=aiohttp.ClientTimeout(total=15),
                ) as resp:
                    if resp.status != 200:
                        error_text = await resp.text()
                        logger.error("AICC backend returned %s: %s", resp.status, error_text)
                        return AiccLLMResponse(
                            content="客服系统暂时繁忙，请稍后再试。"
                        )

                    data = await resp.json()
                    reply = data.get("reply", "")
                    agent_name = data.get("agentName", "")
                    agent_call_id = data.get("agentCallId", "")

                    logger.info(
                        "AiccLLM (direct): got reply from %s → %s",
                        agent_name or "unknown",
                        reply[:80],
                    )

                    return AiccLLMResponse(content=reply, agent_call_id=agent_call_id, agent_name=agent_name)

        except aiohttp.ClientConnectorError as e:
            logger.error("AiccLLM (direct): cannot reach AICC backend at %s → %s", self._api_url, e)
            return AiccLLMResponse(content="语音服务连接失败，请检查网络后重试。")
        except aiohttp.ServerTimeoutError as e:
            logger.error("AiccLLM (direct): AICC backend timed out → %s", e)
            return AiccLLMResponse(content="语音服务响应超时，请稍后重试。")
        except aiohttp.ClientError as e:
            logger.error("AiccLLM (direct): connection failed (%s) → %s", type(e).__name__, e)
            return AiccLLMResponse(content="语音服务连接失败，请检查网络后重试。")
        except Exception as e:
            logger.error("AiccLLM (direct): unexpected error → %s", e)
            return AiccLLMResponse(content="抱歉，处理您的请求时出现了错误。")

    async def chat_stream(self, text: str) -> AsyncIterator[str]:
        """Streaming LLM call — POST to /api/v1/voice/chat/stream, yield complete sentences.

        The SSE endpoint returns:
          data: {"text": "chunk", "done": false, "agentName": "..."}
          data: {"text": "", "done": true, "agentCallId": "..."}

        This method accumulates text and yields when a sentence boundary
        (Chinese punctuation) is detected, enabling the caller to feed
        partial results to TTS before the full response is complete.
        """
        if not text:
            yield "抱歉，我没有听清楚，请再说一遍。"
            return

        if not self._session_id:
            yield "语音服务正在初始化，请稍后再试。"
            return

        logger.info("AiccLLM (stream): sending to AICC backend → %s", text[:80])

        global _last_llm_first_token_ms
        _last_llm_first_token_ms = 0

        try:
            async with aiohttp.ClientSession() as session:
                llm_req_start = time.time()
                async with session.post(
                    f"{self._api_url}/api/v1/voice/chat/stream",
                    json={"session_id": self._session_id, "text": text},
                    timeout=aiohttp.ClientTimeout(total=30),
                ) as resp:
                    if resp.status != 200:
                        error_text = await resp.text()
                        logger.error("AICC stream returned %s: %s", resp.status, error_text)
                        yield "客服系统暂时繁忙，请稍后再试。"
                        return

                    self._agent_call_id = ''
                    self._agent_name = ''
                    buffer = ''  # accumulate text until sentence boundary
                    first_token_recorded = False

                    async for line in resp.content:
                        line = line.strip()
                        if not line or not line.startswith(b"data: "):
                            continue

                        import json
                        try:
                            chunk = json.loads(line[6:])
                        except Exception:
                            continue

                        if chunk.get('agentName'):
                            self._agent_name = chunk['agentName']
                        if chunk.get('agentCallId'):
                            self._agent_call_id = chunk['agentCallId']

                        text_part = chunk.get('text', '')
                        if text_part:
                            if not first_token_recorded:
                                _last_llm_first_token_ms = int((time.time() - llm_req_start) * 1000)
                                first_token_recorded = True
                                logger.info("AiccLLM (stream): first token → %dms", _last_llm_first_token_ms)
                            buffer += text_part
                            # Yield complete sentences
                            while True:
                                match = _SENTENCE_ENDINGS.search(buffer)
                                if not match:
                                    break
                                end = match.end()
                                sentence = buffer[:end].strip()
                                buffer = buffer[end:]
                                if sentence:
                                    logger.info("AiccLLM (stream): sentence → %s", sentence[:60])
                                    yield sentence

                        if chunk.get('done'):
                            break

                    # Flush remaining text (no trailing punctuation)
                    if buffer.strip():
                        logger.info("AiccLLM (stream): flush → %s", buffer.strip()[:60])
                        yield buffer.strip()

        except aiohttp.ClientConnectorError as e:
            logger.error("AiccLLM (stream): cannot reach backend → %s", e)
            yield "语音服务连接失败，请检查网络后重试。"
        except aiohttp.ServerTimeoutError as e:
            logger.error("AiccLLM (stream): timeout → %s", e)
            yield "语音服务响应超时，请稍后重试。"
        except Exception as e:
            logger.error("AiccLLM (stream): unexpected error → %s", e)
            yield "抱歉，处理您的请求时出现了错误。"

    @property
    def agent_call_id(self) -> str:
        return self._agent_call_id

    @property
    def agent_name(self) -> str:
        return self._agent_name
