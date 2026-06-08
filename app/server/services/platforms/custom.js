const axios = require('axios');
const BaseAgentClient = require('./base');
const logger = require('../logger');
const { AgentAPIError } = require('../../utils/errors');

/**
 * Custom / OpenAI-compatible API Client
 *
 * Supports any LLM service that implements the OpenAI chat completions API:
 *   POST {baseUrl}/chat/completions
 *   Body: { model, messages, stream }
 *   Header: Authorization: Bearer {api_key}
 *
 * This allows users to connect arbitrary LLMs (OpenAI, Azure, local LLMs, etc.)
 */

class CustomClient extends BaseAgentClient {
  async chat(agentConfig, messages, sessionId) {
    // system prompt 由用户在前端配置或平台侧自行配置
    const systemPrompt = agentConfig.systemPrompt || '';

    // Convert messages to OpenAI format
    const conversationMessages = [
      { role: 'system', content: systemPrompt },
      ...messages.map(m => ({
        role: m.role === 'agent' ? 'assistant' : (m.role === 'system' ? 'system' : 'user'),
        content: m.content,
      })),
    ];

    const baseUrl = agentConfig.baseUrl || 'https://api.openai.com/v1';
    const modelName = agentConfig.agentId || 'gpt-3.5-turbo';

    const body = {
      model: modelName,
      messages: conversationMessages,
      stream: false,
      temperature: 0.7,
      max_tokens: 2000,
    };

    try {
      logger.info('Custom', `Calling ${baseUrl}/chat/completions with model=${modelName}`);

      const response = await axios.post(
        `${baseUrl}/chat/completions`,
        body,
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${agentConfig.apiKey}`,
          },
          timeout: 15000,
        }
      );

      const content = response.data?.choices?.[0]?.message?.content || '';
      return { content, platform: 'custom', contentType: 'markdown' };
    } catch (err) {
      if (err instanceof AgentAPIError) throw err;
      if (err.code === 'ECONNABORTED') {
        throw new AgentAPIError('LLM API timeout (15s)', 'custom');
      }
      if (err.response) {
        const detail = err.response.data?.error?.message || err.response.statusText;
        throw new AgentAPIError(`LLM API error ${err.response.status}: ${detail}`, 'custom');
      }
      throw new AgentAPIError(`LLM request failed: ${err.message}`, 'custom');
    }
  }
}

module.exports = CustomClient;
