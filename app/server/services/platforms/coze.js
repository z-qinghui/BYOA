const axios = require('axios');
const BaseAgentClient = require('./base');
const logger = require('../logger');
const { AgentAPIError } = require('../../utils/errors');

/**
 * Coze (扣子) API Client
 * Docs: https://www.coze.cn/docs/developer_guides/chat_v3
 *
 * Coze v3 Chat API 非流式调用流程（3步异步）：
 *   1. POST /v3/chat          → 返回 chat_id + conversation_id
 *   2. GET  /v3/chat/retrieve → 轮询直到 status === "completed"
 *   3. GET  /v3/chat/message/list → 获取消息列表，提取 type="answer"
 */

class CozeClient extends BaseAgentClient {
  constructor() {
    super();
    this.baseUrl = 'https://api.coze.cn';
  }

  async chat(agentConfig, messages, sessionId) {
    // 消息直接透传，system prompt 由用户在 Coze 平台侧自行配置
    const userMessages = messages
      .filter(m => m.role === 'user')
      .map(m => ({ role: 'user', content: m.content }));

    const body = {
      bot_id: agentConfig.agentId,
      user_id: `user_${Date.now()}`,
      additional_messages: userMessages,
      stream: false,
    };

    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${agentConfig.apiKey}`,
    };

    try {
      // ========== Step 1: 发起聊天 ==========
      logger.info('Coze', `Step 1: POST /v3/chat`, { botId: agentConfig.agentId });
      const chatResponse = await axios.post(
        `${this.baseUrl}/v3/chat`,
        body,
        { headers, timeout: 15000 }
      );

      const chatJson = chatResponse.data;
      if (chatJson.code !== 0) {
        throw new AgentAPIError(`Coze API error: ${chatJson.msg || chatJson.code}`, 'coze');
      }

      const chatId = chatJson.data?.id;
      const conversationId = chatJson.data?.conversation_id;
      if (!chatId || !conversationId) {
        throw new AgentAPIError('Coze API: missing chat_id or conversation_id in response', 'coze');
      }

      logger.info('Coze', `Chat initiated`, { chatId, conversationId, status: chatJson.data?.status });

      // ========== Step 2: 轮询获取状态 ==========
      const maxAttempts = 30;      // 最多轮询 30 次
      const pollInterval = 500;    // 每次间隔 500ms，总超时约 15s
      let status = chatJson.data?.status;

      for (let i = 0; i < maxAttempts; i++) {
        if (status === 'completed') break;
        if (status === 'failed' || status === 'cancelled') {
          throw new AgentAPIError(`Coze chat ended with status: ${status}`, 'coze');
        }

        await new Promise(resolve => setTimeout(resolve, pollInterval));

        const retrieveResponse = await axios.get(
          `${this.baseUrl}/v3/chat/retrieve?chat_id=${chatId}&conversation_id=${conversationId}`,
          { headers, timeout: 10000 }
        );

        const retrieveJson = retrieveResponse.data;
        if (retrieveJson.code !== 0) {
          throw new AgentAPIError(`Coze retrieve error: ${retrieveJson.msg || retrieveJson.code}`, 'coze');
        }

        status = retrieveJson.data?.status;
        logger.info('Coze', `Poll ${i + 1}/${maxAttempts}`, { chatId, status });
      }

      if (status !== 'completed') {
        throw new AgentAPIError('Coze chat timed out waiting for completion', 'coze');
      }

      // ========== Step 3: 获取消息列表并提取回答 ==========
      logger.info('Coze', `Step 3: GET /v3/chat/message/list`, { chatId, conversationId });
      const messageResponse = await axios.get(
        `${this.baseUrl}/v3/chat/message/list?chat_id=${chatId}&conversation_id=${conversationId}`,
        { headers, timeout: 10000 }
      );

      const messageJson = messageResponse.data;
      if (messageJson.code !== 0) {
        throw new AgentAPIError(`Coze message list error: ${messageJson.msg || messageJson.code}`, 'coze');
      }

      const messageList = messageJson.data || [];
      logger.info('Coze', `Retrieved ${messageList.length} messages`);

      // 提取 type="answer" 的 assistant 消息
      const answerMsg = messageList.find(
        m => m.role === 'assistant' && m.type === 'answer'
      );
      const content = answerMsg?.content || '';

      if (!content) {
        logger.warn('Coze', 'No answer message found in response', { messageList });
      }

      return { content, platform: 'coze', contentType: 'markdown' };
    } catch (err) {
      if (err instanceof AgentAPIError) throw err;
      if (err.code === 'ECONNABORTED') {
        throw new AgentAPIError('Coze API timeout (15s)', 'coze');
      }
      if (err.response) {
        const data = err.response.data;
        const msg = data?.msg || data?.message || `${err.response.status} ${err.response.statusText}`;
        throw new AgentAPIError(`Coze API error: ${msg}`, 'coze');
      }
      throw new AgentAPIError(`Coze request failed: ${err.message}`, 'coze');
    }
  }
}

module.exports = CozeClient;
