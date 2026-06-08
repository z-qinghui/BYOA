/**
 * Custom error classes for consistent error handling across the application.
 */

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true; // Distinguishes expected errors from programming bugs
    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message = 'Validation failed', details = []) {
    super(message, 400, 'VALIDATION_ERROR');
    this.details = details;
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

class AgentAPIError extends AppError {
  constructor(message = 'Agent platform API error', platform = 'unknown') {
    super(message, 502, 'AGENT_API_ERROR');
    this.platform = platform;
  }
}

module.exports = {
  AppError,
  ValidationError,
  NotFoundError,
  AgentAPIError,
};
