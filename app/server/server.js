require('dotenv').config();
const express = require('express');

const config = require('./config');
const logger = require('./services/logger');
const db = require('./services/db');

// Middleware
const errorHandler = require('./middleware/errorHandler');
const requestLogger = require('./middleware/requestLogger');

// Routes
const configRoutes = require('./routes/config');
const chatRoutes = require('./routes/chat');
const channelRoutes = require('./routes/channel');
const sessionRoutes = require('./routes/session');
const agentRoutes = require('./routes/agents');
const monitorRoutes = require('./routes/monitor');
const voiceRoutes = require('./routes/voice');

const app = express();

// ── Body parser ──
app.use(express.json({ limit: '10mb' }));

// ── CORS ──
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin,Content-Type,Accept');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// ── Request logger ──
app.use(requestLogger);

// ── Health check ──
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: Date.now() }));

// ── API Routes ──
app.use('/api/v1/demo/config', configRoutes);
app.use('/api/v1/agent/chat', chatRoutes);
app.use('/api/v1/channel/upgrade', channelRoutes);
app.use('/api/v1/session', sessionRoutes);
app.use('/api/v1/agents', agentRoutes);
app.use('/api/v1/monitor', monitorRoutes);
app.use('/api/v1/voice', voiceRoutes);

// ── Error handler (must be last) ──
app.use(errorHandler);

// ── Session cleanup ──
setInterval(async () => {
  try {
    const count = await db.deleteExpiredSessions();
    if (count > 0) {
      logger.info('Cleanup', `Deleted ${count} expired sessions`);
    }
  } catch (err) {
    logger.error('Cleanup', `Failed to clean expired sessions: ${err.message}`);
  }
}, 60000);

// Export for standalone or Vite middleware
module.exports = { app };

// Standalone mode (node server/server.js)
if (require.main === module) {
  const PORT = config.port;
  app.listen(PORT, '0.0.0.0', () => {
    logger.info('Server', `AICC Backend running on http://0.0.0.0:${PORT}`);
    logger.info('Server', `Environment: ${config.nodeEnv}`);
  });
}
