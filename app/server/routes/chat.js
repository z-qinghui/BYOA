const express = require('express');
const router = express.Router();
const { validateBody } = require('../middleware/validate');
const { ChatBodySchema } = require('../utils/validators');
const db = require('../services/db');
const logger = require('../services/logger');
const { orchestrate } = require('../services/engine');
const { NotFoundError } = require('../utils/errors');

// POST /api/v1/agent/chat — SSE streaming
router.post('/', validateBody(ChatBodySchema), async (req, res, next) => {
  try {
    const { session_id, messages, channel } = req.body;

    const session = await db.getSession(session_id);
    if (!session) {
      throw new NotFoundError('Session not found');
    }

    const userMessage = messages[messages.length - 1]?.content;
    if (!userMessage) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'No message content' } });
    }

    // Save user message
    await db.addMessage({
      sessionId: session_id,
      role: 'user',
      content: userMessage,
      channel: channel || 'text',
    });

    await db.updateSession(session_id, { channel: channel || 'text' });

    // Set up SSE
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    if (res.flushHeaders) res.flushHeaders();

    // Run orchestration (single agent)
    const result = await orchestrate(session_id, userMessage, channel || 'text');

    const content = result.content || '';

    // Split content into sentence/paragraph chunks for natural streaming feel.
    // No artificial character-by-character delay — each chunk fires immediately.
    const chunks = content.split(/(?<=[。！？\n])\s*/).filter(Boolean);
    let i = 0;

    function sendNext() {
      // Build the per-chunk SSE envelope
      const envelope = { choices: [{ delta: { content: '' } }] };

      // Attach contentType and cardData on every chunk so the frontend knows how to render
      if (result.contentType && result.contentType !== 'text') {
        envelope.contentType = result.contentType;
      }
      if (result.cardData) {
        envelope.cardData = result.cardData;
      }

      if (i >= chunks.length) {
        // Done — send agent info
        if (result.agentName) envelope.agentName = result.agentName;

        res.write(`data: ${JSON.stringify(envelope)}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();

        // Save agent message
        db.addMessage({
          sessionId: session_id,
          role: 'agent',
          content: result.content,
          channel: channel || 'text',
        }).catch(err => logger.error('Chat', `Failed to save agent message: ${err.message}`));
        return;
      }
      envelope.choices[0].delta.content = chunks[i];
      res.write(`data: ${JSON.stringify(envelope)}\n\n`);
      i++;
      // ~50ms between sentences for natural pacing (not artificial typing delay)
      setTimeout(sendNext, chunks.length > 3 ? 40 : 20);
    }

    sendNext();

    req.on('close', () => {
      logger.debug('Chat', `SSE connection closed for session ${session_id}`);
    });

  } catch (err) {
    next(err);
  }
});

module.exports = router;
