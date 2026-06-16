"""
Custom TTS plugin for MiMo-V2.5-TTS via chat completions endpoint.

The mimo API uses POST /v1/chat/completions with assistant role message
(not the standard /v1/audio/speech endpoint), requiring a custom plugin.

Supports two modes:
- Non-streaming (ChunkedStream): single HTTP call, returns complete base64 WAV.
  Used by sess.say() path.
- Streaming (SynthesizeStream): SSE with per-chunk base64 raw PCM16 audio.
  Splits text by sentence boundaries (_FlushSentinel), each sentence streams
  independently. Used by the SDK's internal streaming pipeline.

MiMo v2.5 TTS streaming API (verified by curl):
- Request: stream=true, audio.format="pcm16"
- Response: choices[0].delta.audio.data = base64 raw PCM16 (NOT WAV, no header!)
- First SSE line: audio=null + final_text_preview (metadata, skip)
"""

from __future__ import annotations

import base64
import contextlib
import io
import json
import logging
import wave

import aiohttp
from livekit import rtc
from livekit.agents import (
    APIConnectOptions,
    tts,
    utils,
)
from livekit.agents.types import DEFAULT_API_CONNECT_OPTIONS

logger = logging.getLogger("mimo-tts")

# Track last TTS API call duration for latency reporting
_last_tts_api_duration_ms = 0
# Track all TTS API durations within current speech turn (for cumulative reporting)
_tts_api_durations_ms: list = []
# Track time-to-first-chunk for the most recent speech turn
_last_tts_first_chunk_ms = 0


def get_last_tts_api_duration_ms() -> int:
    """Return the total TTS API time for the most recent speech turn."""
    return _last_tts_api_duration_ms


def get_last_tts_first_chunk_ms() -> int:
    """Return the time-to-first-chunk for the most recent speech turn."""
    return _last_tts_first_chunk_ms


def reset_tts_api_durations() -> None:
    """Reset accumulated TTS API durations at start of a new speech turn."""
    global _tts_api_durations_ms
    _tts_api_durations_ms = []

SAMPLE_RATE = 24000
NUM_CHANNELS = 1


def _wav_to_pcm(wav_bytes: bytes) -> tuple[bytes, int, int]:
    """Extract raw PCM data from WAV bytes. Returns (pcm_data, sample_rate, num_channels)."""
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        sample_rate = wf.getframerate()
        num_channels = wf.getnchannels()
        pcm = wf.readframes(wf.getnframes())
    return pcm, sample_rate, num_channels


def _pcm_bytes_to_mono_16bit(pcm: bytes, src_channels: int, sample_width: int) -> bytes:
    """Convert multi-channel PCM to mono 16-bit."""
    import struct
    if src_channels == 1 and sample_width == 2:
        return pcm

    result = bytearray()
    if sample_width == 2:
        fmt = f"<{src_channels}h"
        frame_size = src_channels * 2
        for i in range(0, len(pcm), frame_size):
            samples = struct.unpack(fmt, pcm[i:i + frame_size])
            mono = sum(samples) // src_channels
            result.extend(struct.pack("<h", max(-32768, min(32767, mono))))
    return bytes(result)


class TTS(tts.TTS):
    """MiMo-V2.5-TTS text-to-speech plugin.

    Sends text via chat completions with assistant role,
    receives audio (WAV non-streaming or PCM16 streaming).

    Connection reuse: maintains a single aiohttp.ClientSession across
    all synthesize calls to avoid TCP+TLS handshake overhead.
    """

    def __init__(
        self,
        *,
        base_url: str = "https://token-plan-cn.xiaomimimo.com/v1",
        api_key: str = "",
        model: str = "mimo-v2.5-tts",
        voice: str = "Chloe",
    ) -> None:
        super().__init__(
            # streaming=True prevents the SDK from wrapping this TTS with StreamAdapter
            # + blingfire sentence tokenizer. We handle multi-sentence text by
            # splitting on _FlushSentinel and streaming each sentence independently.
            capabilities=tts.TTSCapabilities(streaming=True),
            sample_rate=SAMPLE_RATE,
            num_channels=NUM_CHANNELS,
        )
        self._base_url = base_url
        self._api_key = api_key
        self._model = model
        self._voice = voice
        self._http_session: aiohttp.ClientSession | None = None

    async def _get_session(self) -> aiohttp.ClientSession:
        """Return a reusable aiohttp session, creating one if needed."""
        if self._http_session is None or self._http_session.closed:
            self._http_session = aiohttp.ClientSession(
                timeout=aiohttp.ClientTimeout(total=30)
            )
        return self._http_session

    async def aclose(self) -> None:
        """Close the reusable HTTP session."""
        if self._http_session and not self._http_session.closed:
            await self._http_session.close()
            self._http_session = None

    @property
    def model(self) -> str:
        return self._model

    @property
    def provider(self) -> str:
        return "mimo"

    def synthesize(
        self,
        text: str,
        *,
        conn_options: APIConnectOptions = DEFAULT_API_CONNECT_OPTIONS,
    ) -> "ChunkedStream":
        """Synthesize speech from text. Returns a stream of SynthesizedAudio chunks."""
        return ChunkedStream(
            tts=self,
            input_text=text,
            conn_options=conn_options,
            base_url=self._base_url,
            api_key=self._api_key,
            model=self._model,
            voice=self._voice,
        )

    def stream(
        self,
        *,
        conn_options: APIConnectOptions = DEFAULT_API_CONNECT_OPTIONS,
    ) -> "SynthesizeStream":
        """Create a streaming TTS stream."""
        return SynthesizeStream(
            tts=self,
            conn_options=conn_options,
            base_url=self._base_url,
            api_key=self._api_key,
            model=self._model,
            voice=self._voice,
        )


class ChunkedStream(tts.ChunkedStream):
    """Non-streaming chunked TTS — fetches complete WAV audio, outputs as frames.

    Used by sess.say() path. Preserves backward compatibility with the
    original non-streaming API (stream: false, returns base64 WAV).
    """

    def __init__(
        self,
        *,
        tts: TTS,
        input_text: str,
        conn_options: APIConnectOptions,
        base_url: str,
        api_key: str,
        model: str,
        voice: str,
    ) -> None:
        super().__init__(tts=tts, input_text=input_text, conn_options=conn_options)
        self._base_url = base_url
        self._api_key = api_key
        self._model = model
        self._voice = voice

    async def _run(self, output_emitter: tts.AudioEmitter) -> None:
        """Fetch TTS audio from mimo API and push to output emitter."""
        import time as _time
        _t_run_start = _time.time()
        logger.info("TTS:_run() STARTED text='%.40s...'", self._input_text)

        try:
            # Initialize output as raw PCM
            output_emitter.initialize(
                request_id=utils.shortuuid(),
                sample_rate=SAMPLE_RATE,
                num_channels=NUM_CHANNELS,
                mime_type="audio/pcm",
                stream=False,
            )

            # Request TTS from mimo API (non-streaming)
            payload = {
                "model": self._model,
                "messages": [
                    {
                        "role": "assistant",
                        "content": self._input_text,
                    }
                ],
                "audio": {
                    "voice": self._voice,
                },
            }

            headers = {
                "api-key": self._api_key,
                "Content-Type": "application/json",
            }
            url = f"{self._base_url}/chat/completions"

            _t_http_start = _time.time()
            logger.info("TTS: HTTP request START (%.0fms since _run start)", (_t_http_start - _t_run_start) * 1000)

            # Use reusable session from parent TTS instance
            session = await self._tts._get_session()
            async with session.post(url, json=payload, headers=headers) as resp:
                _t_http_done = _time.time()
                _http_ms = int((_t_http_done - _t_http_start) * 1000)
                global _last_tts_api_duration_ms, _tts_api_durations_ms, _last_tts_first_chunk_ms
                _tts_api_durations_ms.append(_http_ms)
                _last_tts_api_duration_ms = sum(_tts_api_durations_ms)
                _last_tts_first_chunk_ms = _http_ms  # non-streaming: first chunk = full response
                logger.info("TTS: HTTP response received in %dms (status=%s)", _http_ms, resp.status)
                if resp.status != 200:
                    body = await resp.text()
                    logger.error("TTS: HTTP error %s: %s", resp.status, body[:300])
                    from livekit.agents import APIError
                    raise APIError(f"MiMo TTS error: {resp.status} - {body[:200]}")

                result = await resp.json()

            if "error" in result:
                logger.error("TTS: API returned error: %s", result["error"])
                from livekit.agents import APIError
                raise APIError(f"MiMo TTS error: {result['error']}")

            choices = result.get("choices", [])
            if not choices:
                logger.error("TTS: no choices in response. Full response: %s", str(result)[:500])
                from livekit.agents import APIError
                raise APIError("MiMo TTS: no choices in response")

            message = choices[0].get("message", {})
            audio = message.get("audio", {})

            if not isinstance(audio, dict) or "data" not in audio:
                logger.error("TTS: no audio data. Message keys: %s, audio=%s", list(message.keys()), str(audio)[:200])
                from livekit.agents import APIError
                raise APIError(
                    f"MiMo TTS: no audio data. Message keys: {list(message.keys())}"
                )

            wav_bytes = base64.b64decode(audio["data"])
            logger.info(
                "TTS: synthesized %d bytes, text='%.50s...', voice=%s, id=%s",
                len(wav_bytes),
                self._input_text,
                self._voice,
                audio.get("id", "N/A"),
            )

            # Extract PCM from WAV and push
            pcm, wav_sr, wav_channels = _wav_to_pcm(wav_bytes)
            pcm = _pcm_bytes_to_mono_16bit(pcm, wav_channels, 2)

            # Push PCM bytes — AudioEmitter handles frame assembly and sample rate conversion
            output_emitter.push(pcm)
            output_emitter.flush()

            logger.info("TTS: _run() COMPLETED successfully (%dms total)", int((_time.time() - _t_run_start) * 1000))

        except Exception as e:
            logger.error("TTS: _run() FAILED after %dms: %s (%s)", int((_time.time() - _t_run_start) * 1000), e, type(e).__name__, exc_info=True)
            raise


class SynthesizeStream(tts.SynthesizeStream):
    """Streaming TTS — true SSE streaming with per-chunk raw PCM16 audio.

    Splits text by sentence boundaries (_FlushSentinel), then streams
    each sentence independently via SSE. Each SSE chunk contains a
    base64-encoded raw PCM16 audio fragment (no WAV header) that is
    pushed immediately, enabling "play while synthesizing" behavior.
    """

    def __init__(
        self,
        *,
        tts: TTS,
        conn_options: APIConnectOptions,
        base_url: str,
        api_key: str,
        model: str,
        voice: str,
    ) -> None:
        super().__init__(tts=tts, conn_options=conn_options)
        self._base_url = base_url
        self._api_key = api_key
        self._model = model
        self._voice = voice

    async def _run(self, output_emitter: tts.AudioEmitter) -> None:
        """Read text tokens, split by sentence boundary, stream each sentence via SSE.

        Each _FlushSentinel marks a sentence boundary. We accumulate text
        between boundaries, then stream each sentence independently via
        MiMo's SSE streaming API (stream: true, audio.format: pcm16).
        """

        # 1. Collect sentences by splitting on _FlushSentinel
        sentences: list[str] = []
        current = ""

        while True:
            try:
                data = await self._input_ch.__anext__()
            except StopAsyncIteration:
                break

            if isinstance(data, tts.SynthesizeStream._FlushSentinel):
                if current.strip():
                    sentences.append(current.strip())
                current = ""
            else:
                current += data

        # Don't forget remaining text after last sentinel
        if current.strip():
            sentences.append(current.strip())

        if not sentences:
            logger.info("TTS stream: no text to synthesize")
            return

        logger.info("TTS stream: %d sentence(s) to synthesize", len(sentences))

        # 2. Initialize as streaming output (supports start_segment/end_segment)
        output_emitter.initialize(
            request_id=utils.shortuuid(),
            sample_rate=SAMPLE_RATE,
            num_channels=NUM_CHANNELS,
            mime_type="audio/pcm",
            stream=True,
        )

        # 3. Stream each sentence independently
        for i, sentence in enumerate(sentences):
            logger.info("TTS stream: sentence %d/%d '%.40s...'", i + 1, len(sentences), sentence)
            await self._stream_sentence(output_emitter, sentence)

    async def _stream_sentence(self, output_emitter: tts.AudioEmitter, text: str) -> None:
        """Stream a single sentence via SSE, pushing raw PCM16 chunks as they arrive.

        MiMo v2.5 TTS streaming API (verified by curl test):
        - Request: POST /v1/chat/completions, stream: true, audio.format: "pcm16"
        - Response SSE lines:
          1st line: audio=null, final_text_preview="..." (metadata, skipped)
          N lines:  audio.data="<base64 raw PCM16>" (no WAV header!)
          Last:     finish_reason="stop", audio=null
          Sentinel: "data: [DONE]"
        - Field: choices[0].delta.audio.data
        - Audio format: raw PCM16 16-bit signed little-endian, mono, 24kHz
          (verified: first bytes are 0x00 silence, NOT RIFF/WAV header)
        """
        import time as _time
        _t0 = _time.time()

        session = await self._tts._get_session()

        payload = {
            "model": self._model,
            "messages": [
                {"role": "user", "content": ""},
                {"role": "assistant", "content": text},
            ],
            "audio": {
                "format": "pcm16",
                "voice": self._voice,
            },
            "stream": True,
        }

        headers = {
            "api-key": self._api_key,
            "Content-Type": "application/json",
        }
        url = f"{self._base_url}/chat/completions"

        output_emitter.start_segment(segment_id=utils.shortuuid())

        chunk_count = 0
        first_chunk_ms = 0

        try:
            async with session.post(url, json=payload, headers=headers) as resp:
                if resp.status != 200:
                    body = await resp.text()
                    logger.error("TTS stream error: %s %s", resp.status, body[:300])
                    output_emitter.end_segment()
                    return

                async for line in resp.content:
                    line = line.strip()
                    if not line:
                        continue
                    if not line.startswith(b"data: "):
                        continue

                    data_str = line[6:].decode("utf-8")
                    if data_str == "[DONE]":
                        break

                    try:
                        chunk = json.loads(data_str)
                        audio_obj = chunk["choices"][0]["delta"].get("audio")
                        if not audio_obj or "data" not in audio_obj:
                            # Skip metadata lines (audio=null or no data field)
                            continue

                        # Raw PCM16 — push directly, no WAV extraction needed
                        pcm = base64.b64decode(audio_obj["data"])
                        output_emitter.push(pcm)
                        chunk_count += 1

                        # Record time-to-first-chunk
                        if chunk_count == 1:
                            first_chunk_ms = int((_time.time() - _t0) * 1000)

                    except (json.JSONDecodeError, KeyError, IndexError) as e:
                        logger.debug("TTS stream: skip malformed chunk: %s", e)
                        continue

            output_emitter.end_segment()
        except Exception as e:
            logger.error("TTS stream: _stream_sentence FAILED after %dms: %s (%s)", int((_time.time() - _t0) * 1000), e, type(e).__name__, exc_info=True)
            with contextlib.suppress(Exception):
                output_emitter.end_segment()
            raise

        _t1 = _time.time()
        _http_ms = int((_t1 - _t0) * 1000)

        # Update latency tracking
        global _last_tts_api_duration_ms, _tts_api_durations_ms, _last_tts_first_chunk_ms
        _tts_api_durations_ms.append(_http_ms)
        _last_tts_api_duration_ms = sum(_tts_api_durations_ms)
        _last_tts_first_chunk_ms = first_chunk_ms

        logger.info(
            "TTS stream: %dms total, first_chunk=%dms, %d chunks, text='%.40s...'",
            _http_ms, first_chunk_ms, chunk_count, text,
        )
