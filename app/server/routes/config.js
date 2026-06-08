const express = require('express');
const router = express.Router();
const { validateBody } = require('../middleware/validate');
const { SaveConfigBodySchema } = require('../utils/validators');
const db = require('../services/db');
const auth = require('../services/auth');
const logger = require('../services/logger');

// POST /api/v1/demo/config
router.post('/', validateBody(SaveConfigBodySchema), async (req, res, next) => {
  try {
    const { agents, channels, historyConfig } = req.body;
    const sessionId = `sid_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const expireAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    // Store historyConfig inside agents JSON so engine can read it per-session
    const agentsWithConfig = {
      agents,
      historyConfig: historyConfig || { maxMessages: 20 },
    };

    await db.createSession({
      id: sessionId,
      userId: `user_${Date.now()}`,
      channel: 'text',
      status: 'active',
      agents: JSON.stringify(agentsWithConfig),
      expireAt,
    });

    await db.saveConfig({
      sessionId,
      agents: JSON.stringify(agentsWithConfig),
      channels: JSON.stringify(channels),
      expireAt,
    });

    const jwt = auth.generateSessionJWT(sessionId);
    const qrUrl = `${req.protocol}://${req.get('host')}/#/demo?sid=${sessionId}&token=${encodeURIComponent(jwt)}`;

    logger.info('Config', `Created session ${sessionId} with ${agents.length} agents`);

    res.json({
      session_id: sessionId,
      qr_url: qrUrl,
      token: jwt,
      expire_at: expireAt.getTime(),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
