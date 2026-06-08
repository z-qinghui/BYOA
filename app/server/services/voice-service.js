/**
 * Voice Call Service — LiveKit bridge
 *
 * Manages LiveKit rooms for voice calls.
 * Each session gets a dedicated LiveKit room.
 *
 * Audio pipeline:
 *   User audio → LiveKit → voice-service → MiMo ASR → engine.js → MiMo TTS → LiveKit → User hears Agent
 *
 * Requires LiveKit Server running (docker-compose from livekit/)
 */

const { AccessToken } = require('livekit-server-sdk');
const config = require('../config');
const logger = require('./logger');

// Track active voice sessions
const activeSessions = new Map();

/**
 * Generate a LiveKit access token for a user to join a voice room
 */
async function generateToken(sessionId, participantId) {
  // Use a project-specific room so frontend + Python agent meet in the same LiveKit room
  const roomName = process.env.LIVEKIT_ROOM || 'aicc-demo-room';

  const at = new AccessToken(
    config.livekit.apiKey,
    config.livekit.apiSecret,
    {
      identity: participantId || `user-${sessionId}`,
      name: `User ${sessionId}`,
      ttl: 3600, // 1 hour
    }
  );

  at.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  const token = await at.toJwt();

  return {
    token,
    room: roomName,
    participantId: participantId || `user-${sessionId}`,
  };
}

/**
 * Start a voice session — create LiveKit room metadata
 */
async function startSession(sessionId) {
  if (activeSessions.has(sessionId)) {
    logger.warn('VoiceService', `Session ${sessionId} already active`);
    return activeSessions.get(sessionId);
  }

  const roomName = process.env.LIVEKIT_ROOM || 'aicc-demo-room';
  const sessionData = {
    sessionId,
    roomName,
    createdAt: Date.now(),
    active: true,
  };

  activeSessions.set(sessionId, sessionData);
  logger.info('VoiceService', `Started voice session ${sessionId} → room ${roomName}`);

  return sessionData;
}

/**
 * Stop a voice session
 */
async function stopSession(sessionId) {
  const session = activeSessions.get(sessionId);
  if (!session) {
    logger.warn('VoiceService', `Session ${sessionId} not found`);
    return { stopped: false, reason: 'session not found' };
  }

  activeSessions.delete(sessionId);
  logger.info('VoiceService', `Stopped voice session ${sessionId}`);

  return { stopped: true };
}

/**
 * Check if a voice session is active
 */
function getSession(sessionId) {
  return activeSessions.get(sessionId) || null;
}

module.exports = {
  generateToken,
  startSession,
  stopSession,
  getSession,
};
