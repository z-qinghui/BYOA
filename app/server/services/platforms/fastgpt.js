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

  _buildBody(messages, sessionId, stream = false) {
    const history = messages.map(m => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.content,
    }));
    const body = { variables: {}, messages: history, stream };
    if (sessionId) body.chatId = sessionId;
    return body;
  }

  async chat(agentConfig, messages, sessionId) {
    const body = this._buildBody(messages, sessionId, false);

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

  /**
   * Streaming variant — FastGPT uses OpenAI-compatible SSE format.
   */
  async *chatStream(agentConfig, messages, sessionId) {
    const body = this._buildBody(messages, sessionId, true);

    try {
      logger.info('FastGPT', `Streaming ${this.baseUrl}/v1/chat/completions`);

      const response = await axios.post(
        `${this.baseUrl}/v1/chat/completions`,
        body,
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${agentConfig.apiKey}`,
          },
          timeout: 30000,
          responseType: 'stream',
        }
      );

      let buffer = '';
      for await (const chunk of response.data) {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;
          const data = trimmed.slice(6);
          if (data === '[DONE]') return;

          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta;
            if (delta?.content) {
              yield { text: delta.content, done: false, platform: 'fastgpt' };
            }
          } catch { /* skip malformed */ }
        }
      }
    } catch (err) {
      if (err instanceof AgentAPIError) throw err;
      logger.warn('FastGPT', `Stream error, falling back: ${err.message}`);
      const result = await this.chat(agentConfig, messages, sessionId);
      yield { text: result.content, done: true, platform: 'fastgpt' };
    }
  }
}

module.exports = FastGPTClient;
