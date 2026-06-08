const logger = require('../services/logger');

/**
 * Express middleware for logging incoming requests.
 */
function requestLogger(req, res, next) {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const label = 'HTTP';
    const message = `${req.method} ${req.path} ${res.statusCode} ${duration}ms`;
    const meta = {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration,
      ip: req.ip,
    };

    if (res.statusCode >= 500) {
      logger.error(label, message, meta);
    } else if (res.statusCode >= 400) {
      logger.warn(label, message, meta);
    } else {
      logger.info(label, message, meta);
    }
  });

  next();
}

module.exports = requestLogger;
