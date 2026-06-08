const logger = require('../services/logger');
const { AppError } = require('../utils/errors');

/**
 * Unified error handling middleware.
 * Catches all errors, logs them, and returns consistent JSON responses.
 */
function errorHandler(err, req, res, next) {
  // Log the error
  logger.error('ErrorHandler', err.message, {
    code: err.code,
    statusCode: err.statusCode,
    path: req.path,
    method: req.method,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });

  // Operational errors (expected) — return user-friendly message
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details && { details: err.details }),
      },
    });
  }

  // Zod validation errors
  if (err.name === 'ZodError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.errors.map(e => ({
          path: e.path.join('.'),
          message: e.message,
        })),
      },
    });
  }

  // Prisma errors
  if (err.code?.startsWith('P')) {
    // Prisma error codes: https://www.prisma.io/docs/reference/api-reference/error-reference
    const statusCode = err.code === 'P2025' ? 404 : 500;
    const message = err.code === 'P2025' ? 'Resource not found' : 'Database error';
    return res.status(statusCode).json({
      error: { code: 'DATABASE_ERROR', message },
    });
  }

  // Unknown errors — don't leak details in production
  const message = process.env.NODE_ENV === 'development'
    ? err.message
    : 'Internal server error';

  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message },
  });
}

module.exports = errorHandler;
