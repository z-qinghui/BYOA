const axios = require('axios');
const BaseAgentClient = require('./base');
const config = require('../../config');
const logger = require('../logger');
const { AgentAPIError } = require('../../utils/errors');

/**
 * FastGPT API Client
 * Docs: https://doc.fastgpt.cn/docs/development/openapi/
 */

class FastGPTClient extends BaseAgentClient {
  constructor() {
    super();
    this.baseUrl = config.fastgptBaseUrl;
  }

  async chat(agentConfig, messages, sessionId) {
    // 消息直接透传给 FastGPT，system prompt 由用户在 FastGPT 平台侧自行配置
    const history = messages.map(m => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.content,
    }));

    const body = {
      variables: {},
      messages: history,
    };
    // 测试连接不传 chatId（FastGPT 自动生成），真实会话用 sessionId 隔离
    if (sessionId) {
      body.chatId = sessionId;
    }

    try {
      logger.info('FastGPT', `Calling ${this.baseUrl}/v1/chat/completions`, { agentId: agentConfig.agentId });

      const response = await axios.post(
        `${this.baseUrl}/v1/chat/completions`,
        body,
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${agentConfig.apiKey}`,
          },
          timeout: 15000,
        }
      );

      const json = response.data;
      if (json.choices && json.choices[0]) {
        const content = json.choices[0].message?.content || json.choices[0].delta?.content || json.choices[0].text || '';
        return { content, platform: 'fastgpt', contentType: 'markdown' };
      }

      if (json.error) {
        throw new AgentAPIError(json.error.message || JSON.stringify(json.error), 'fastgpt');
      }

      throw new AgentAPIError('Invalid response from FastGPT', 'fastgpt');
    } catch (err) {
      if (err instanceof AgentAPIError) throw err;
      if (err.code === 'ECONNABORTED') {
        throw new AgentAPIError('FastGPT API timeout (15s)', 'fastgpt');
      }
      if (err.response) {
        throw new AgentAPIError(`FastGPT API error: ${err.response.status} ${err.response.statusText}`, 'fastgpt');
      }
      throw new AgentAPIError(`FastGPT request failed: ${err.message}`, 'fastgpt');
    }
  }
}

module.exports = FastGPTClient;
