const express = require('express');
const router = express.Router();
const { validateBody } = require('../middleware/validate');
const { VoiceStartBodySchema, VoiceStopBodySchema } = require('../utils/validators');
const voiceService = require('../services/voice-service');
const config = require('../config');
const db = require('../services/db');
const logger = require('../services/logger');

// POST /api/v1/voice/start — Start a voice call session
router.post('/start', validateBody(VoiceStartBodySchema), async (req, res, next) => {
  try {
    const { session_id } = req.body;

    // Verify session exists
    const session = await db.getSession(session_id);
    if (!session) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Session not found' } });
    }

    // Start voice session
    const voiceSession = await voiceService.startSession(session_id);

    // Generate token for the user
    const { token, room } = await voiceService.generateToken(session_id, `user-${session_id}`);

    logger.info('Voice', `Voice call started for session ${session_id}, room=${room}`);

    res.json({
      success: true,
      token,
      room,
      url: config.livekit.host.replace('http', 'ws'),
      sessionId: session_id,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/voice/stop — Stop a voice call session
router.post('/stop', validateBody(VoiceStopBodySchema), async (req, res, next) => {
  try {
    const { session_id } = req.body;

    const result = await voiceService.stopSession(session_id);
    logger.info('Voice', `Voice call stopped for session ${session_id}`);

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/voice/status — Check voice session status
router.get('/status', async (req, res, next) => {
  try {
    const { session_id } = req.query;
    if (!session_id) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'session_id is required' } });
    }

    const voiceSession = voiceService.getSession(session_id);
    const active = voiceSession !== null;

    res.json({
      success: true,
      data: {
        active,
        sessionId: session_id,
        roomName: voiceSession?.roomName || null,
        elapsedSeconds: voiceSession ? Math.floor((Date.now() - voiceSession.createdAt) / 1000) : 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/voice/chat — Called by Python agent: process voice input through AICC engine
router.post('/chat', async (req, res, next) => {
  try {
    const { session_id, text } = req.body;

    if (!session_id || !text) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'session_id and text are required' } });
    }

    // Verify session exists
    const session = await db.getSession(session_id);
    if (!session) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Session not found' } });
    }

    // Save user message to DB so engine.orchestrate() can include it in agent context
    await db.addMessage({
      sessionId: session_id,
      role: 'user',
      content: text,
      channel: 'voice',
    });

    const engine = require('../services/engine');
    const result = await engine.orchestrate(session_id, text, 'voice');

    logger.info('Voice', `Voice chat processed for session ${session_id}, agent=${result.agentName || 'none'}`);

    // Save agent reply to message table for subsequent conversation context
    db.addMessage({
      sessionId: session_id,
      role: 'agent',
      content: result.content,
      channel: 'voice',
    }).catch(err => logger.error('Voice', `Failed to save agent message: ${err.message}`));

    res.json({
      success: true,
      reply: result.content,
      agentName: result.agentName,
      agentCallId: result.agentCallId || null,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/voice/chat/stream — SSE streaming variant for voice TTS pipeline
router.post('/chat/stream', async (req, res) => {
  try {
    const { session_id, text } = req.body;

    if (!session_id || !text) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'session_id and text are required' } });
    }

    const session = await db.getSession(session_id);
    if (!session) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Session not found' } });
    }

    // Save user message
    await db.addMessage({
      sessionId: session_id,
      role: 'user',
      content: text,
      channel: 'voice',
    });

    // SSE headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no', // nginx passthrough
    });

    const engine = require('../services/engine');
    let fullReply = '';
    let agentName = '';
    let agentCallId = '';

    for await (const chunk of engine.orchestrateStream(session_id, text, 'voice')) {
      if (chunk.agentName) agentName = chunk.agentName;
      if (chunk.agentCallId) agentCallId = chunk.agentCallId;
      fullReply += chunk.text || '';

      // Send SSE event
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);

      if (chunk.done && chunk.agentCallId) {
        // Final signal — break after sending
        break;
      }
    }

    // Save agent reply to DB
    if (fullReply) {
      db.addMessage({
        sessionId: session_id,
        role: 'agent',
        content: fullReply,
        channel: 'voice',
      }).catch(err => logger.error('Voice', `Failed to save agent message: ${err.message}`));
    }

    logger.info('Voice', `Voice stream completed for ${session_id}, agent=${agentName}, ${fullReply.length} chars`);
    res.end();
  } catch (err) {
    logger.error('Voice', `Stream error: ${err.message}`);
    if (!res.headersSent) {
      res.status(500).json({ error: { code: 'INTERNAL', message: 'Stream failed' } });
    } else {
      res.end();
    }
  }
});

const latencyStore = require('../services/voice-latency-store');

// POST /api/v1/voice/latency — Called by Python agent after each voice interaction
router.post('/latency', async (req, res) => {
  try {
    const { session_id, agent_call_id, timestamp, stt_time_ms, llm_time_ms, llm_first_token_ms, tts_time_ms, tts_first_chunk_ms, ttfa_ms, total_time_ms, user_text, agent_reply } = req.body;

    const ttsMs = tts_time_ms || 0
    const firstChunkMs = tts_first_chunk_ms || 0
    const ttfaMs = ttfa_ms || 0

    latencyStore.addEntry({
      sessionId: session_id,
      agentCallId: agent_call_id || '',
      timestamp,
      stt_time_ms: stt_time_ms || 0,
      llm_time_ms: llm_time_ms || 0,
      llm_first_token_ms: llm_first_token_ms || 0,
      tts_time_ms: ttsMs,
      tts_first_chunk_ms: firstChunkMs,
      ttfa_ms: ttfaMs,
      total_time_ms: total_time_ms || 0,
      user_text: user_text || '',
      agent_reply: agent_reply || '',
    });

    logger.info('Voice', `Latency: TTFA=${ttfaMs}ms (ASR=${stt_time_ms}+LLM=${llm_time_ms}+TTS首包=${firstChunkMs}ms) LLM首token=${llm_first_token_ms||0}ms TTS总=${ttsMs}ms`);

    res.json({ success: true });
  } catch (err) {
    logger.error('Voice', `Latency record failed: ${err.message}`);
    res.status(500).json({ error: { code: 'INTERNAL', message: 'Failed to record latency' } });
  }
});

module.exports = router;
