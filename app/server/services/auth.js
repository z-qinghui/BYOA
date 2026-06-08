const crypto = require('crypto');
const config = require('../config');

const JWT_SECRET = config.jwtSecret;

function generateSessionJWT(sessionId) {
  const payload = { sid: sessionId, iat: Date.now(), exp: Date.now() + 24 * 60 * 60 * 1000 };
  const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

module.exports = { generateSessionJWT };
