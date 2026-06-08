const axios = require('axios');
const BaseAgentClient = require('./base');
const logger = require('../logger');
const { AgentAPIError } = require('../../utils/errors');

/**
 * Alibaba Bailian (百炼) API Client
 * Docs: https://help.aliyun.com/document_detail/2580333.html
 *
 * Note: This is a stub implementation. Update endpoints once real
 * Bailian credentials are available.
 */

class BailianClient extends BaseAgentClient {
  constructor() {
    super();
    this.baseUrl = 'https://dashscope.aliyuncs.com/api/v1';
  }

  async chat(agentConfig, messages, sessionId) {
    // system prompt 由用户在百炼平台侧自行配置，如前端传入则透传
    const prompt = messages[messages.length - 1]?.content || '';

    const body = {
      input: {
        prompt,
      },
      parameters: {
        system_prompt: agentConfig.systemPrompt || '',
      },
    };

    try {
      logger.info('Bailian', `Calling ${this.baseUrl}/apps/${agentConfig.agentId}/completion`, { agentId: agentConfig.agentId });

      const response = await axios.post(
        `${this.baseUrl}/apps/${agentConfig.agentId}/completion`,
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
      const content = json.output?.text || json.output?.content || '';
      return { content, platform: 'bailian', contentType: 'markdown' };
    } catch (err) {
      if (err instanceof AgentAPIError) throw err;
      if (err.code === 'ECONNABORTED') {
        throw new AgentAPIError('Bailian API timeout (15s)', 'bailian');
      }
      if (err.response) {
        throw new AgentAPIError(`Bailian API error: ${err.response.status} ${err.response.statusText}`, 'bailian');
      }
      throw new AgentAPIError(`Bailian request failed: ${err.message}`, 'bailian');
    }
  }
}

module.exports = BailianClient;
