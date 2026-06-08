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

const latencyStore = require('../services/voice-latency-store');

// POST /api/v1/voice/latency — Called by Python agent after each voice interaction
router.post('/latency', async (req, res) => {
  try {
    const { session_id, agent_call_id, timestamp, stt_time_ms, llm_time_ms, tts_time_ms, tts_api_ms, tts_playout_ms, total_time_ms, user_text, agent_reply } = req.body;

    // tts_time_ms = API + playout (combined), tts_api_ms = API only, tts_playout_ms = audio playout only
    const apiMs = tts_api_ms || 0
    const playoutMs = tts_playout_ms || 0
    const combinedTtsMs = tts_time_ms || (apiMs + playoutMs) || 0

    latencyStore.addEntry({
      sessionId: session_id,
      agentCallId: agent_call_id || '',
      timestamp,
      stt_time_ms: stt_time_ms || 0,
      llm_time_ms: llm_time_ms || 0,
      tts_time_ms: combinedTtsMs,
      tts_api_ms: apiMs,
      tts_playout_ms: playoutMs,
      total_time_ms: total_time_ms || 0,
      user_text: user_text || '',
      agent_reply: agent_reply || '',
    });

    logger.info('Voice', `Latency recorded: ASR=${stt_time_ms}ms LLM=${llm_time_ms}ms TTS=API(${apiMs}ms)+Playout(${playoutMs}ms)=${combinedTtsMs}ms Total=${total_time_ms}ms`);

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
