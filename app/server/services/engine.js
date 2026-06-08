/**
 * Agent Orchestration Engine (Lightweight)
 *
 * Core logic:
 * 1. Pick first eligible agent from session config
 * 2. Dispatch to platform API with full conversation context
 */

const db = require('./db');
const logger = require('./logger');
const config = require('../config');
const { AgentAPIError } = require('../utils/errors');

// Platform clients
const FastGPTClient = require('./platforms/fastgpt');
const CozeClient = require('./platforms/coze');
const DifyClient = require('./platforms/dify');
const BailianClient = require('./platforms/bailian');
const CustomClient = require('./platforms/custom');

const CLIENTS = {
  fastgpt: new FastGPTClient(),
  coze: new CozeClient(),
  dify: new DifyClient(),
  bailian: new BailianClient(),
  custom: new CustomClient(),
};

// ── Mock fallback (only when explicitly enabled) ──
const MOCK_RESPONSES = [
  '您好！我是AICC智能客服助手，很高兴为您服务。请问有什么可以帮您的？',
  '收到您的消息，让我来协助处理。',
  '好的，我了解了，正在为您查询相关信息。',
];

async function mockFallback(agent) {
  if (!config.mockFallbackEnabled) {
    throw new AgentAPIError('Mock fallback is disabled', agent.platform);
  }
  logger.info('Engine', `Using mock fallback for ${agent.name} (${agent.platform})`);
  await new Promise(r => setTimeout(r, 300 + Math.random() * 700));
  const text = MOCK_RESPONSES[Math.floor(Math.random() * MOCK_RESPONSES.length)];
  return { content: text, platform: agent.platform };
}

// ── Agent dispatcher ──
async function callAgent(agent, messages, sessionId) {
  const client = CLIENTS[agent.platform];
  if (!client) {
    logger.warn('Engine', `Unknown platform: ${agent.platform}`);
    return mockFallback(agent);
  }

  try {
    return await client.chat(agent, messages, sessionId);
  } catch (err) {
    if (err instanceof AgentAPIError) {
      logger.warn('Engine', `${agent.platform} API error for ${agent.name}: ${err.message}`);
    } else {
      logger.error('Engine', `Unexpected error calling ${agent.platform}: ${err.message}`);
    }
    if (config.mockFallbackEnabled) {
      return mockFallback(agent);
    }
    throw err;
  }
}

// ── Single-agent orchestration ──
async function orchestrate(sessionId, userMessage, channel = 'text') {
  const session = await db.getSession(sessionId);
  if (!session) {
    return { content: '会话不存在或已过期，请重新扫码。', agentName: null };
  }

  const agentsRaw = JSON.parse(session.agents || '[]');
  const agents = Array.isArray(agentsRaw) ? agentsRaw : (agentsRaw.agents || []);
  const sessionHistoryConfig = Array.isArray(agentsRaw) ? null : agentsRaw.historyConfig;

  if (agents.length === 0) {
    return { content: '抱歉，当前没有可用的Agent，请先到配置页面添加Agent。', agentName: null };
  }

  // Pick first agent matching the channel, or first agent regardless
  const agent = agents.find(a => (a.channels || []).includes(channel)) || agents[0];

  const maxHistory = sessionHistoryConfig?.maxMessages ?? (config.maxHistoryMessages || 20);
  const history = await db.getRecentMessages(sessionId, maxHistory);

  const start = Date.now();
  logger.info('Engine', `Calling agent ${agent.name} (${agent.platform})`);

  try {
    const result = await callAgent(agent, history, sessionId);

    const callRecord = await db.logAgentCall({
      sessionId,
      agentId: agent.id,
      agentName: agent.name,
      platform: agent.platform,
      channel,
      userMessage,
      agentResponse: result.content,
      responseTime: Date.now() - start,
      success: true,
    });

    return {
      content: result.content,
      agentName: agent.name,
      contentType: result.contentType || 'text',
      cardData: result.cardData || null,
      agentCallId: callRecord.id,
    };
  } catch (e) {
    await db.logAgentCall({
      sessionId,
      agentId: agent.id,
      agentName: agent.name,
      platform: agent.platform,
      channel,
      userMessage,
      agentResponse: '',
      responseTime: Date.now() - start,
      success: false,
      error: e.message,
    });
    return { content: '服务暂时不可用，请稍后重试。', agentName: agent.name };
  }
}

async function testAgent(agentConfig) {
  const client = CLIENTS[agentConfig.platform];
  if (!client) {
    throw new Error(`Unknown platform: ${agentConfig.platform}`);
  }
  await client.chat(agentConfig, [{ role: 'user', content: 'Hello' }]);
}

module.exports = { orchestrate, testAgent };
