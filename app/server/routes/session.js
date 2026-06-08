const express = require('express');
const router = express.Router();
const { validateParams } = require('../middleware/validate');
const { SessionIdParamSchema } = require('../utils/validators');
const db = require('../services/db');
const { NotFoundError } = require('../utils/errors');

// GET /api/v1/session/:sessionId
router.get('/:sessionId', validateParams(SessionIdParamSchema), async (req, res, next) => {
  try {
    const session = await db.getSessionWithMessages(req.params.sessionId);
    if (!session) {
      throw new NotFoundError('Session not found');
    }

    const config = await db.getConfig(req.params.sessionId);
    const channels = config ? JSON.parse(config.channels || '[]') : ['text', 'voice', 'video'];

    res.json({
      session: {
        id: session.id,
        channel: session.channel,
        status: session.status,
        agents: (() => {
          const raw = JSON.parse(session.agents || '[]');
          return Array.isArray(raw) ? raw : (raw.agents || []);
        })(),
        channels,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        expireAt: session.expireAt,
      },
      messages: session.messages.map(m => ({
        id: m.id,
        role: m.role,
        content: m.content,
        channel: m.channel,
        timestamp: m.timestamp.getTime(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
