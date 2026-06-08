const { PrismaClient } = require('@prisma/client');
const logger = require('./logger');

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development'
    ? ['query', 'info', 'warn', 'error']
    : ['warn', 'error'],
});

// Log connection status
prisma.$connect()
  .then(() => logger.info('Prisma', 'Connected to SQLite database'))
  .catch(err => logger.error('Prisma', 'Failed to connect', { error: err.message }));

// ── Session ──
async function createSession(data) {
  return prisma.session.create({ data });
}

async function getSession(id) {
  return prisma.session.findUnique({ where: { id } });
}

async function getSessionWithMessages(id) {
  return prisma.session.findUnique({
    where: { id },
    include: { messages: { orderBy: { timestamp: 'asc' } } },
  });
}

async function updateSession(id, data) {
  return prisma.session.update({
    where: { id },
    data: { ...data, updatedAt: new Date() },
  });
}

async function deleteExpiredSessions() {
  const result = await prisma.session.deleteMany({
    where: { expireAt: { lt: new Date() } },
  });
  if (result.count > 0) {
    logger.info('DB', `Cleaned up ${result.count} expired sessions`);
  }
  return result.count;
}

// ── Message ──
async function addMessage(data) {
  return prisma.message.create({ data });
}

async function getMessages(sessionId) {
  return prisma.message.findMany({
    where: { sessionId },
    orderBy: { timestamp: 'asc' },
  });
}

async function getRecentMessages(sessionId, limit = 10) {
  return prisma.message.findMany({
    where: { sessionId },
    orderBy: { timestamp: 'desc' },
    take: limit,
  }).then(msgs => msgs.reverse());
}

// ── Config ──
async function saveConfig(data) {
  return prisma.config.create({ data });
}

async function getConfig(sessionId) {
  return prisma.config.findFirst({
    where: { sessionId },
    orderBy: { createdAt: 'desc' },
  });
}

// ── Agent Call ──
async function logAgentCall(data) {
  return prisma.agentCall.create({ data });
}

async function getAgentCalls(sessionId, limit = 50) {
  return prisma.agentCall.findMany({
    where: sessionId ? { sessionId } : undefined,
    orderBy: { timestamp: 'desc' },
    take: limit,
  });
}

async function getAgentStats() {
  const calls = await prisma.agentCall.groupBy({
    by: ['platform'],
    _count: { id: true },
    _avg: { responseTime: true },
    where: { success: true },
  });
  const totalCalls = await prisma.agentCall.count();
  const successCalls = await prisma.agentCall.count({ where: { success: true } });
  return { calls, totalCalls, successCalls, successRate: totalCalls > 0 ? (successCalls / totalCalls) : 0 };
}

// ── Channel Status ──
async function setChannelStatus(data) {
  return prisma.channelStatus.create({ data });
}

async function getChannelStatus(sessionId) {
  return prisma.channelStatus.findFirst({
    where: { sessionId },
    orderBy: { upgradedAt: 'desc' },
  });
}

// ── Monitoring ──
async function getSessionStats() {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [active, totalToday, avgResponseTime] = await Promise.all([
    prisma.session.count({ where: { status: 'active', expireAt: { gt: now } } }),
    prisma.session.count({ where: { createdAt: { gte: todayStart } } }),
    prisma.agentCall.aggregate({ _avg: { responseTime: true } }),
  ]);

  return { active, totalToday, avgResponseTime: avgResponseTime._avg.responseTime || 0 };
}

async function getActiveSessions(limit = 50) {
  const now = new Date();
  return prisma.session.findMany({
    where: { status: 'active', expireAt: { gt: now } },
    orderBy: { updatedAt: 'desc' },
    take: limit,
    select: { id: true, userId: true, channel: true, status: true, agents: true, createdAt: true, updatedAt: true, expireAt: true },
  });
}

async function getChannelStats() {
  const stats = await prisma.agentCall.groupBy({
    by: ['channel'],
    _count: { id: true },
  });
  return stats;
}

module.exports = {
  prisma,
  createSession,
  getSession,
  getSessionWithMessages,
  updateSession,
  deleteExpiredSessions,
  addMessage,
  getMessages,
  getRecentMessages,
  saveConfig,
  getConfig,
  logAgentCall,
  getAgentCalls,
  getAgentStats,
  setChannelStatus,
  getChannelStatus,
  getSessionStats,
  getActiveSessions,
  getChannelStats,
};
