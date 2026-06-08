"""
Custom LiveKit Agents LLM plugin that routes conversations through the
AICC backend engine.js instead of using its own LLM directly.

This ensures:
- Intent recognition → configured Agent routing (FastGPT/Coze/Dify/Custom)
- Session-level context sharing with text chat
- The user hears responses from THEIR configured agent, not MiMo's built-in LLM
"""

import logging
from dataclasses import dataclass, field
from typing import Optional

import aiohttp

logger = logging.getLogger("aicc-llm")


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
