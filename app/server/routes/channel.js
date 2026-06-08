const express = require('express');
const router = express.Router();
const { validateBody } = require('../middleware/validate');
const { ChannelUpgradeBodySchema } = require('../utils/validators');
const db = require('../services/db');
const { NotFoundError } = require('../utils/errors');
const logger = require('../services/logger');

// POST /api/v1/channel/upgrade
router.post('/', validateBody(ChannelUpgradeBodySchema), async (req, res, next) => {
  try {
    const { session_id, target, reason } = req.body;
    const session = await db.getSession(session_id);
    if (!session) {
      throw new NotFoundError('Session not found');
    }

    const prev = session.channel;
    await db.updateSession(session_id, {
      channel: target,
      status: target === 'video' ? 'upgrading' : 'active',
    });

    await db.setChannelStatus({
      sessionId: session_id,
      current: target,
      previous: prev,
      upgradeReason: reason || '用户请求',
    });

    logger.info('Channel', `Session ${session_id} upgraded: ${prev} -> ${target}`);

    res.json({ success: true, from: prev, to: target });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
