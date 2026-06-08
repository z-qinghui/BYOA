const { ValidationError } = require('../utils/errors');

/**
 * Zod validation middleware factory.
 * Usage: app.post('/api/endpoint', validateBody(Schema), handler)
 */
function validateBody(schema) {
  return async (req, res, next) => {
    try {
      req.body = await schema.parseAsync(req.body);
      next();
    } catch (err) {
      next(err);
    }
  };
}

function validateQuery(schema) {
  return async (req, res, next) => {
    try {
      req.query = await schema.parseAsync(req.query);
      next();
    } catch (err) {
      next(err);
    }
  };
}

function validateParams(schema) {
  return async (req, res, next) => {
    try {
      req.params = await schema.parseAsync(req.params);
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { validateBody, validateQuery, validateParams };
