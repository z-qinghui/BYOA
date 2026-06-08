"""
LiveKit Voice AI Agent with MiMo-V2.5 models.

Direct room connection (no worker dispatch needed for local demo).

Usage:
    python -m src.agent
"""

import os
import json
import sys
import asyncio
import contextlib
import logging
import time
from pathlib import Path
from datetime import datetime

import aiohttp
from dotenv import load_dotenv
from livekit import rtc, api
from livekit.agents import (
    AgentSession,
    Agent,
    AutoSubscribe,
    room_io,
)
from livekit.plugins import openai

from .mimo_stt import STT as MimoSTT, get_last_stt_duration_ms
from .mimo_tts import TTS as MimoTTS, get_last_tts_api_duration_ms, reset_tts_api_durations
from .aicc_llm import AiccLLM

# Silero VAD
try:
    from livekit.plugins import silero
    _HAS_SILERO = True
except ImportError:
    silero = None
    _HAS_SILERO = False

# Load .env
_project_root = Path(__file__).resolve().parent.parent
load_dotenv(_project_root / ".env")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("mimo-agent")

# ---- Config ----
MIMO_BASE_URL = os.getenv("MIMO_BASE_URL", "https://token-plan-cn.xiaomimimo.com/v1")
MIMO_API_KEY = os.getenv("MIMOAPIKEY", "")

LIVEKIT_URL = os.getenv("LIVEKIT_URL", "ws://localhost:7880")
LIVEKIT_API_KEY = os.getenv("LIVEKIT_API_KEY", "devkey")
LIVEKIT_API_SECRET = os.getenv("LIVEKIT_API_SECRET", "secretsecretsecretsecret1234")
AICC_BACKEND_URL = os.getenv("AICC_BACKEND_URL", "http://localhost:5173")

ROOM_NAME = os.getenv("ROOM_NAME", "aicc-demo-room")
AGENT_IDENTITY = os.getenv("AGENT_IDENTITY", "mimo-agent-" + datetime.now().strftime("%H%M%S"))

# PID file to prevent multiple agent processes
PID_FILE = "/tmp/mimo-agent.pid"


def _check_and_write_pid():
    """Ensure only one agent process runs at a time. Returns True if OK to proceed."""
    if os.path.exists(PID_FILE):
        try:
            with open(PID_FILE, "r") as f:
                old_pid = int(f.read().strip())
            # Check if the old process is still running
            os.kill(old_pid, 0)  # Signal 0 just checks existence
            logger.error(
                "Another agent is already running (PID=%d). "
                "Stop it first or remove %s if stale.",
                old_pid, PID_FILE,
            )
            return False
        except (ValueError, OSError, ProcessLookupError):
            # PID file is stale — process no longer exists
            logger.warning("Removing stale PID file (PID=%s no longer running)",
                           open(PID_FILE).read().strip())
            os.remove(PID_FILE)
    with open(PID_FILE, "w") as f:
        f.write(str(os.getpid()))
    logger.info("Agent PID=%d written to %s", os.getpid(), PID_FILE)
    return True


def _cleanup_pid():
    """Remove PID file on shutdown — only if it contains our own PID."""
    try:
        if os.path.exists(PID_FILE):
            with open(PID_FILE, "r") as f:
                stored_pid = f.read().strip()
            if stored_pid == str(os.getpid()):
                os.remove(PID_FILE)
                logger.info("PID file removed: %s", PID_FILE)
            else:
                logger.debug("PID file belongs to another process (%s), not removing", stored_pid)
    except Exception:
        pass

# ---- Session tracking ----
# The AICC session_id is received from the frontend via LiveKit data message.
# It maps the LiveKit user to a specific AICC backend session for agent routing.
_current_session_id = [""]  # list so nested functions can mutate
_current_llm = [None]       # reference to AiccLLM instance for in-place session_id update
_current_session = [None]   # reference to AgentSession for manual reply triggering

# Voice config — can be changed at runtime via /api/voice endpoint
VOICE_CONFIG_FILE = os.getenv("VOICE_CONFIG_FILE", "/tmp/mimo_voice.txt")

# VAD config — can be changed at runtime via /api/vad endpoint
VAD_CONFIG_FILE = os.getenv("VAD_CONFIG_FILE", "/tmp/mimo_vad.json")

# LLM config — can be changed at runtime via /api/llm endpoint
LLM_CONFIG_FILE = os.getenv("LLM_CONFIG_FILE", "/tmp/mimo_llm.json")


def get_current_voice() -> str:
    """Read the current voice from config file, env var, or default."""
    # Env var takes priority
    env_voice = os.getenv("MIMO_TTS_VOICE", "")
    if env_voice:
        return env_voice
    # Try config file (written by token server when user changes voice)
    try:
        if os.path.exists(VOICE_CONFIG_FILE):
            with open(VOICE_CONFIG_FILE) as f:
                voice = f.read().strip()
                if voice:
                    return voice
    except Exception:
        pass
    return "冰糖"  # Default Chinese female voice


def get_vad_config() -> dict:
    """Read VAD config from JSON file, with defaults."""
    defaults = {
        "min_silence_duration": 0.8,   # Was 0.25s — too aggressive, split mid-sentence pauses
        "min_speech_duration": 0.5,    # Was 0.30s — filter short noise bursts
        "activation_threshold": 0.5,
    }
    try:
        if os.path.exists(VAD_CONFIG_FILE):
            with open(VAD_CONFIG_FILE) as f:
                data = json.load(f)
                if isinstance(data, dict):
                    for key in defaults:
                        if key in data and isinstance(data[key], (int, float)):
                            defaults[key] = float(data[key])
    except Exception:
        pass
    return defaults


def get_llm_config() -> dict:
    """Read LLM config from JSON file, with defaults."""
    defaults = {
        "thinking_enabled": False,  # Disable thinking for faster voice response
    }
    try:
        if os.path.exists(LLM_CONFIG_FILE):
            with open(LLM_CONFIG_FILE) as f:
                data = json.load(f)
                if isinstance(data, dict):
                    for key in defaults:
                        if key in data:
                            defaults[key] = bool(data[key])
    except Exception:
        pass
    return defaults


async def _data_publisher(room, queue):
    """Background task: publish data messages from queue as soon as they arrive.

    Queue items are (msg_type, payload) where payload is either:
    - str: treated as "text" field → {"type": msg_type, "text": str}
    - dict: merged directly → {"type": msg_type, **dict}
    """
    while True:
        msg_type, payload = await queue.get()
        try:
            if isinstance(payload, dict):
                msg = json.dumps({"type": msg_type, **payload})
            else:
                msg = json.dumps({"type": msg_type, "text": str(payload)})
            await room.local_participant.publish_data(
                msg.encode(),
                reliable=True,
            )
        except Exception as e:
            logger.warning("Failed to publish %s: %s", msg_type, e)
        queue.task_done()


def create_session() -> tuple[AgentSession, AiccLLM]:
    """Create a configured AgentSession with MiMo STT/TTS + AICC Backend LLM.

    Returns (AgentSession, AiccLLM) so the caller can update session_id in-place.
    """

    logger.info("Creating AgentSession with MiMo models + AICC backend...")
    logger.info("  MIMO Base URL: %s", MIMO_BASE_URL)
    logger.info("  AICC Backend: %s", AICC_BACKEND_URL)
    logger.info("  Session ID: %s", _current_session_id[0] or "(waiting for frontend)")
    logger.info("  STT: mimo-v2.5-asr")
    logger.info("  TTS: mimo-v2.5-tts")

    if _HAS_SILERO:
        vad_config = get_vad_config()
        min_silence = vad_config["min_silence_duration"]
        min_speech = vad_config["min_speech_duration"]
        activation = vad_config.get("activation_threshold", 0.5)
        logger.info("  VAD: silero (min_silence=%.2fs, min_speech=%.2fs, activation=%.1f)",
                    min_silence, min_speech, activation)
        vad = silero.VAD.load(
            min_silence_duration=min_silence,
            min_speech_duration=min_speech,
            activation_threshold=activation,
        )
    else:
        logger.warning("  VAD: silero not installed, using default")
        vad = None

    llm = AiccLLM(
        api_url=AICC_BACKEND_URL,
        session_id=_current_session_id[0],
    )

    agent_session = AgentSession(
        vad=vad,
        stt=MimoSTT(
            base_url=MIMO_BASE_URL,
            api_key=MIMO_API_KEY,
            model="mimo-v2.5-asr",
            language="zh",
        ),
        # llm is intentionally NOT passed here.
        # Our custom on_user_transcribed handler calls llm.chat_text() directly,
        # then uses sess.say() for TTS. If we pass llm to AgentSession, the SDK's
        # internal pipeline ALSO creates a speech (via generate_reply), resulting
        # in TWO concurrent speeches queued in _scheduling_task. The SDK-internal
        # speech is scheduled first and blocks our custom TTS speech forever.
        llm=None,
        tts=MimoTTS(
            base_url=MIMO_BASE_URL,
            api_key=MIMO_API_KEY,
            model="mimo-v2.5-tts",
            voice=get_current_voice(),
        ),
    )

    return agent_session, llm


async def _cleanup_stale_agents():
    """Remove stale agent participants from the LiveKit room before connecting.

    When an agent process is killed, its LiveKit room session persists until
    the server's participant timeout (typically 15-30s). This stale participant
    confuses AgentSession track management, causing it to unsubscribe from
    legitimate user audio tracks.

    This function uses the LiveKit Server API to forcibly remove any
    mimo-agent-* participants (except the current agent) from the room.
    """
    http_url = LIVEKIT_URL.replace("ws://", "http://")

    # Admin token with room_admin grant
    admin_token = api.AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET) \
        .with_identity("admin-cleaner") \
        .with_grants(api.VideoGrants(
            room_admin=True,
            room=ROOM_NAME,
        )).to_jwt()

    headers = {
        "Authorization": f"Bearer {admin_token}",
        "Content-Type": "application/json",
    }

    try:
        import aiohttp
        async with aiohttp.ClientSession() as session:
            # List participants in the room
            list_url = f"{http_url}/twirp/livekit.RoomService/ListParticipants"
            async with session.post(list_url, headers=headers,
                                    json={"room": ROOM_NAME},
                                    timeout=aiohttp.ClientTimeout(total=5)) as resp:
                if resp.status != 200:
                    logger.warning("Failed to list room participants: %s", resp.status)
                    return
                data = await resp.json()

            participants = data.get("participants", [])
            for p in participants:
                identity = p.get("identity", "")
                # Remove stale mimo-agent-* participants from previous sessions
                if identity.startswith("mimo-agent-") and identity != AGENT_IDENTITY:
                    logger.info(
                        "Removing stale agent participant: %s (sid=%s)",
                        identity, p.get("sid", "?"),
                    )
                    remove_url = (
                        f"{http_url}/twirp/livekit.RoomService/RemoveParticipant"
                    )
                    async with session.post(
                        remove_url, headers=headers,
                        json={"room": ROOM_NAME, "identity": identity},
                        timeout=aiohttp.ClientTimeout(total=5),
                    ) as rm_resp:
                        if rm_resp.status == 200:
                            logger.info("Successfully removed %s", identity)
                        else:
                            logger.warning(
                                "Failed to remove %s: %s", identity, rm_resp.status
                            )
    except Exception as e:
        logger.warning("Failed to clean up stale agents: %s", e)


async def main():
    """Connect agent directly to a room and start listening."""

    if not MIMO_API_KEY:
        logger.error("MIMOAPIKEY not set. Add to .env or set as environment variable.")
        return

    # 0.5. Ensure only one agent process is running
    if not _check_and_write_pid():
        logger.error("Exiting to avoid duplicate agent processes.")
        _cleanup_pid()
        return

    # 0. Clean up stale agent participants from previous sessions
    await _cleanup_stale_agents()

    # 1. Generate access token for the agent
    token = api.AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET) \
        .with_identity(AGENT_IDENTITY) \
        .with_name("MiMo AI Assistant") \
        .with_grants(api.VideoGrants(
            room_join=True,
            room=ROOM_NAME,
            can_publish=True,
            can_subscribe=True,
        )).to_jwt()

    logger.info("Agent identity: %s, room: %s", AGENT_IDENTITY, ROOM_NAME)

    # 2. Create and connect room
    room = rtc.Room()
    try:
        await room.connect(LIVEKIT_URL, token)
        logger.info("Connected to room: %s", ROOM_NAME)
        # Log existing participants and tracks
        for p in room.remote_participants.values():
            logger.info("  Remote participant: %s (sid=%s)", p.identity, p.sid)
            for t in p.track_publications.values():
                logger.info("    Track: %s kind=%s source=%s muted=%s", t.sid, t.kind, t.source, t.muted)
    except Exception as e:
        logger.error("Failed to connect to room: %s", e)
        _cleanup_pid()
        return

    # Track current user for auto-restart on identity change.
    # SDK's ParticipantAudioInputStream rejects tracks from new identities
    # after the first participant is set. Workaround: restart agent process.
    _current_user_identity = [None]  # list so nested functions can mutate
    _restart_needed = [False]

    def _is_agent(identity: str) -> bool:
        return identity.startswith("mimo-agent-") or identity.startswith("admin")

    # Register track subscription handler for debugging
    @room.on("track_subscribed")
    def on_track_subscribed(track, publication, participant):
        logger.info("Subscribed to track: %s kind=%s source=%s from %s",
                     track.sid, track.kind,
                     getattr(publication, 'source', '?'),
                     getattr(participant, 'identity', '?'))

    @room.on("track_unsubscribed")
    def on_track_unsubscribed(track, publication, participant):
        logger.info("Unsubscribed from track: %s kind=%s from %s",
                     track.sid, track.kind,
                     getattr(participant, 'identity', '?'))

    @room.on("participant_connected")
    def on_participant_connected(participant):
        if _is_agent(participant.identity):
            return
        if _current_user_identity[0] is None:
            _current_user_identity[0] = participant.identity
            logger.info("Active user: %s", participant.identity)
        elif _current_user_identity[0] != participant.identity:
            logger.info(
                "User changed: %s -> %s, scheduling agent restart",
                _current_user_identity[0], participant.identity,
            )
            _restart_needed[0] = True

    # Check for existing non-agent participants (handler won't fire for them)
    for p in room.remote_participants.values():
        if not _is_agent(p.identity):
            if _current_user_identity[0] is None:
                _current_user_identity[0] = p.identity
                logger.info("Active user: %s", p.identity)

    # 3. Listen for session_id data messages from the frontend
    @room.on("data_received")
    def on_data_received(packet):
        """Handle data messages from the frontend.

        The SDK passes a DataPacket object with fields: data (bytes), kind, participant, topic.
        """
        try:
            payload = packet.data if hasattr(packet, 'data') else packet
            if isinstance(payload, bytes):
                data = json.loads(payload.decode("utf-8"))
            else:
                # Already decoded or not bytes
                return

            msg_type = data.get("type", "")
            logger.debug("Data received: type=%s from=%s", msg_type,
                         getattr(getattr(packet, 'participant', None), 'identity', 'unknown'))
            if msg_type == "session_id":
                sid = data.get("session_id", "")
                if sid and sid != _current_session_id[0]:
                    logger.info("Session ID changed: %s → %s (updating LLM in-place)",
                                _current_session_id[0] or "none", sid)
                    _current_session_id[0] = sid
                    # Update LLM's session_id without restarting the agent
                    if _current_llm[0] is not None:
                        _current_llm[0].set_session_id(sid)
                        logger.info("LLM session_id updated successfully")
            else:
                logger.info("Unknown data msg type=%s", msg_type)
        except json.JSONDecodeError:
            pass  # Not a JSON data message (binary), ignore
        except Exception as e:
            logger.warning("Error processing data message: %s", e)

    # 4. Create data message queue + publisher (ensures real-time delivery)
    data_queue = asyncio.Queue()
    publisher_task = asyncio.create_task(_data_publisher(room, data_queue),
                                         name="data_publisher")

    # 5. Direct LLM + TTS handler — bypasses AgentSession speech pipeline
    # (AgentSession's INTERRUPTION_TIMEOUT is too short for slow MiMo STT)
    _speak_lock = asyncio.Lock()  # Prevent overlapping say() calls from interrupting each other
    _is_speaking = [False]  # Atomic guard — skip new speech while agent is still responding

    async def _handle_user_speech(text: str, llm, sess, data_queue):
        """Call AiccLLM directly, publish reply to frontend, then speak via TTS.
        After TTS completes, POST timing data to AICC backend for monitoring."""
        # Prevent cascading: if agent is already speaking, skip new user speech.
        # Without this guard, rapid VAD triggers flood the TTS queue and cause
        # 15s playout timeouts + duplicate replies.
        if _is_speaking[0]:
            logger.info("Agent is speaking, skipping new user speech: %s", text[:30])
            return
        _is_speaking[0] = True
        t0 = time.time()
        stt_duration_ms = get_last_stt_duration_ms()
        reset_tts_api_durations()  # Start fresh for this speech turn

        try:
            # Call AICC backend via AiccLLM (chat_text bypasses chat_ctx extraction)
            response = await llm.chat_text(text)
            t1 = time.time()
            llm_duration_ms = int((t1 - t0) * 1000)

            reply = response.content if hasattr(response, 'content') else str(response)
            if not reply:
                logger.warning("LLM returned empty response")
                return

            agent_call_id = response.agent_call_id if hasattr(response, 'agent_call_id') else ''
            agent_name = response.agent_name if hasattr(response, 'agent_name') else ''
            logger.info("Direct LLM reply (%dms, callId=%s, agent=%s): %s", llm_duration_ms, agent_call_id[:12] if agent_call_id else 'none', agent_name or 'unknown', reply[:80])

            # Publish agent reply to frontend IMMEDIATELY after LLM returns,
            # before TTS playout. This ensures correct ordering with user_speech.
            _published_agent_texts.add(reply)
            try:
                data_queue.put_nowait(("agent_speech", {"text": reply, "agent_name": agent_name}))
            except asyncio.QueueFull:
                logger.warning("Data queue full, dropping agent_speech")

            tts_api_ms = 0
            tts_playout_ms = 0
            if sess is not None and sess._started and not sess._closing:
                async with _speak_lock:
                    _t_lock = time.time()
                    logger.info("Speaking via TTS (locked, wait=%.0fms)...", (_t_lock - t1) * 1000)
                    try:
                        # Phase 1: TTS API call (synthesize audio from text)
                        # Note: sess.say() returns immediately (schedules speech).
                        # Actual MiMo TTS API time is tracked inside mimo_tts.py.
                        handle = sess.say(reply, allow_interruptions=False)
                        logger.info("TTS: sess.say() returned, handle=%s", handle)

                        # Phase 2: Wait for audio playout to finish on client
                        # Cap playout wait at 25s (was 15s) — long replies can
                        # generate 15-20s of audio that needs time to play.
                        playout_start = time.time()
                        logger.info("TTS: waiting for playout (timeout=25s)...")
                        await asyncio.wait_for(handle.wait_for_playout(), timeout=25.0)
                        tts_playout_ms = int((time.time() - playout_start) * 1000)
                        # Read actual TTS API time from the plugin
                        tts_api_ms = get_last_tts_api_duration_ms()
                        logger.info("TTS playback completed (api=%dms, playout=%dms)", tts_api_ms, tts_playout_ms)
                    except asyncio.TimeoutError:
                        tts_playout_ms = int((time.time() - playout_start) * 1000)
                        tts_api_ms = get_last_tts_api_duration_ms()
                        logger.warning("TTS playout timed out after %dms (api=%dms), continuing", tts_playout_ms, tts_api_ms)
                    except Exception as e:
                        logger.warning("TTS say failed: %s", e)
                        tts_api_ms = get_last_tts_api_duration_ms()

            tts_duration_ms = tts_api_ms + tts_playout_ms

            t2 = time.time()
            total_duration_ms = int((t2 - t0) * 1000)

            # Publish latency data to frontend via LiveKit data message
            try:
                data_queue.put_nowait(("voice_latency", {
                    "agent_name": agent_name,
                    "stt_time_ms": stt_duration_ms,
                    "llm_time_ms": llm_duration_ms,
                    "tts_time_ms": tts_duration_ms,
                    "tts_api_ms": tts_api_ms,
                    "tts_playout_ms": tts_playout_ms,
                    "total_time_ms": total_duration_ms,
                }))
            except asyncio.QueueFull:
                pass

            # POST timing data to AICC backend asynchronously
            asyncio.create_task(_post_latency_data(
                session_id=_current_session_id[0],
                agent_call_id=agent_call_id,
                stt_time_ms=stt_duration_ms,
                llm_time_ms=llm_duration_ms,
                tts_time_ms=tts_duration_ms,
                tts_api_ms=tts_api_ms,
                tts_playout_ms=tts_playout_ms,
                total_time_ms=total_duration_ms,
                user_text=text,
                agent_reply=reply,
            ))

        except Exception as e:
            logger.error("_handle_user_speech failed: %s", e)
        finally:
            _is_speaking[0] = False

    # Track published/processed texts to avoid duplicates across dual paths + session restarts.
    # Two separate sets: user inputs (prevent reprocessing same speech) and agent replies (prevent re-publishing).
    _processed_user_texts: set = set()
    _published_agent_texts: set = set()

    async def _post_latency_data(
        session_id: str,
        agent_call_id: str,
        stt_time_ms: int,
        llm_time_ms: int,
        tts_time_ms: int,
        tts_api_ms: int,
        tts_playout_ms: int,
        total_time_ms: int,
        user_text: str,
        agent_reply: str,
    ):
        """POST voice latency metrics to AICC backend for monitoring."""
        try:
            payload = {
                "session_id": session_id,
                "agent_call_id": agent_call_id,
                "timestamp": datetime.now().isoformat(),
                "stt_time_ms": stt_time_ms,
                "llm_time_ms": llm_time_ms,
                "tts_time_ms": tts_time_ms,
                "tts_api_ms": tts_api_ms,
                "tts_playout_ms": tts_playout_ms,
                "total_time_ms": total_time_ms,
                "user_text": user_text[:200],
                "agent_reply": agent_reply[:200],
            }
            async with aiohttp.ClientSession() as session:
                async with session.post(
                    f"{AICC_BACKEND_URL}/api/v1/voice/latency",
                    json=payload,
                    timeout=aiohttp.ClientTimeout(total=3),
                ) as resp:
                    if resp.status != 200:
                        logger.warning("Failed to post latency data: %s", resp.status)
        except Exception as e:
            logger.debug("Latency post skipped: %s", e)

    def on_user_transcribed(ev):
        """Publish user's speech text AND directly call LLM + TTS.

        The AgentSession's speech pipeline is designed for fast STT services.
        MiMo STT takes 3-7 seconds, exceeding the SDK's 5s INTERRUPTION_TIMEOUT,
        so commit_user_turn is never called. We bypass the entire AgentSession
        speech pipeline and call AiccLLM + TTS directly.
        """
        text = getattr(ev, "transcript", "")
        if text and getattr(ev, "is_final", False) and len(text.strip()) >= 2:
            logger.info("User said: %s", text)
            try:
                data_queue.put_nowait(("user_speech", text))
            except asyncio.QueueFull:
                logger.warning("Data queue full, dropping user_speech")

            # Bypass AgentSession pipeline — call LLM directly
            llm = _current_llm[0]
            sess = _current_session[0]
            if llm is not None and text not in _processed_user_texts:
                _processed_user_texts.add(text)
                asyncio.create_task(_handle_user_speech(text, llm, sess, data_queue))

    def on_conversation_item(ev):
        """[DEPRECATED] Publish agent's response text to the room — fallback path.

        DISABLED as of 2026-06-05: the direct path in _handle_user_speech already
        publishes agent_speech immediately after LLM returns. This callback caused
        duplicate messages when the AgentSession pipeline fired it for the same reply,
        and when session restarts replayed ALL prior conversation items (only the last
        was deduped by the old single-value _last_published_agent_speech check).

        Kept for reference; can be re-enabled if the direct path is removed."""
        item = getattr(ev, "item", None)
        if item and hasattr(item, "role") and item.role == "assistant" and item.content:
            raw = item.content
            # item.content may be a list of strings or a list of ContentPart dicts
            if isinstance(raw, list):
                parts = []
                for part in raw:
                    if isinstance(part, str):
                        parts.append(part)
                    elif isinstance(part, dict) and "text" in part:
                        parts.append(part["text"])
                    elif isinstance(part, dict) and "content" in part:
                        parts.append(str(part["content"]))
                    else:
                        parts.append(str(part))
                text = "".join(parts)
            else:
                text = str(raw)
            # Skip if already published by the direct path in _handle_user_speech
            if text in _published_agent_texts:
                return
            _published_agent_texts.add(text)
            logger.info("Agent said (fallback): %s", text)
            try:
                data_queue.put_nowait(("agent_speech", text))
            except asyncio.QueueFull:
                logger.warning("Data queue full, dropping agent_speech")

    # 6. Session lifecycle loop — handles user identity changes without process restart.
    # CRITICAL: AgentSession.start() returns when the session is initialized and listening,
    # NOT when the session ends. We must wait for the "close" event to know when the
    # session actually terminates.

    _current_llm[0] = None

    while True:
        # Wait for a user (non-agent participant) to be connected
        if _current_user_identity[0] is None:
            logger.info("Waiting for user to connect to room...")
            while _current_user_identity[0] is None:
                # Check if there's a user in the room now
                for p in room.remote_participants.values():
                    if not _is_agent(p.identity):
                        _current_user_identity[0] = p.identity
                        logger.info("Active user: %s", p.identity)
                        break
                if _current_user_identity[0] is None:
                    await asyncio.sleep(1)

        # Extract session_id from user identity (format: "user-{session_id}")
        user_identity = _current_user_identity[0]
        if user_identity and user_identity.startswith("user-") and not _current_session_id[0]:
            extracted_sid = user_identity[5:]  # Strip "user-" prefix
            if extracted_sid:
                logger.info("Extracted session_id from user identity: %s", extracted_sid)
                _current_session_id[0] = extracted_sid

        logger.info("Starting agent session (user=%s, sid=%s)...",
                    user_identity, _current_session_id[0] or "(waiting)")

        # Create agent + session
        agent = Agent(
            instructions=(
                "你是一个友好的中文语音助手，名字叫MiMo。"
                "请用简洁、自然的中文回答问题。"
                "回答时保持语音友好、亲切的语气。"
                "每次回答尽量控制在2-3句话以内，方便语音交互。"
            ),
        )

        session, llm_instance = create_session()
        _current_llm[0] = llm_instance
        _current_session[0] = session  # Store for manual reply triggering

        # Set up event listeners for real-time chat display.
        # NOTE: on_conversation_item is DISABLED — the direct path in _handle_user_speech
        # already publishes agent_speech immediately after LLM returns. Keeping both paths
        # active causes duplicate messages when the AgentSession pipeline fires the callback
        # for the same reply (or when session restarts replay all prior conversation items).
        session.on("user_input_transcribed", on_user_transcribed)
        # session.on("conversation_item_added", on_conversation_item)  # DISABLED: dual-path dedup

        # Create a future that resolves when the session actually closes
        close_fut: asyncio.Future = asyncio.Future()

        def on_session_close(ev):
            if not close_fut.done():
                close_fut.set_result(ev)

        session.on("close", on_session_close)

        # Start the session (returns when initialized and listening)
        start_failed = False
        try:
            await session.start(
                agent=agent,
                room=room,
                room_options=room_io.RoomOptions(
                    audio_input=room_io.AudioInputOptions(),
                    audio_output=room_io.AudioOutputOptions(),
                    close_on_disconnect=False,
                ),
            )
            logger.info("Session started, listening for speech...")
        except Exception as e:
            logger.warning("Session start failed: %s", e)
            start_failed = True

        # Wait for the session to actually end (close event),
        # but also check periodically if restart is needed (new user identity)
        if not start_failed:
            while not close_fut.done():
                done, _ = await asyncio.wait(
                    [close_fut], timeout=1.0
                )
                if close_fut.done():
                    break
                if _restart_needed[0]:
                    logger.info("Restart needed (new user), closing current session...")
                    with contextlib.suppress(Exception):
                        await session.aclose()
                    break

            if close_fut.done():
                close_ev = close_fut.result()
                reason = getattr(close_ev, "reason", "unknown") if close_ev else "unknown"
                logger.info("Agent session ended (reason=%s)", reason)
        else:
            logger.info("Agent session start failed, cleaning up...")

        # Clean up the current session
        with contextlib.suppress(Exception):
            await session.aclose()

        # Check if we need to restart for a new user
        if _restart_needed[0]:
            logger.info("Restarting session for new user identity...")
            _restart_needed[0] = False
            await asyncio.sleep(1)
            continue

        # User disconnected without a new one — go back to waiting
        logger.info("User disconnected, waiting for new connection...")
        _current_user_identity[0] = None
        await asyncio.sleep(1)
        # Loop continues → wait for next user

    publisher_task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await publisher_task
    await room.disconnect()
    _cleanup_pid()


if __name__ == "__main__":
    asyncio.run(main())
