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

function _buildMessages(agentConfig, messages) {
  const systemPrompt = agentConfig.systemPrompt || '';
  return [
    { role: 'system', content: systemPrompt },
    ...messages.map(m => ({
      role: m.role === 'agent' ? 'assistant' : (m.role === 'system' ? 'system' : 'user'),
      content: m.content,
    })),
  ];
}

class CustomClient extends BaseAgentClient {
  async chat(agentConfig, messages, sessionId) {
    const conversationMessages = _buildMessages(agentConfig, messages);
    const baseUrl = agentConfig.baseUrl || 'https://api.openai.com/v1';
    const modelName = agentConfig.agentId || 'gpt-3.5-turbo';

    const body = {
      model: modelName,
      messages: conversationMessages,
      stream: false,
      temperature: 0.7,
      max_tokens: 2000,
      thinking: { type: 'disabled' },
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

  /**
   * Streaming variant — yields text chunks via OpenAI-compatible SSE.
   * SSE format: data: {"choices":[{"delta":{"content":"..."}}]}
   */
  async *chatStream(agentConfig, messages, sessionId) {
    const conversationMessages = _buildMessages(agentConfig, messages);
    const baseUrl = agentConfig.baseUrl || 'https://api.openai.com/v1';
    const modelName = agentConfig.agentId || 'gpt-3.5-turbo';

    const body = {
      model: modelName,
      messages: conversationMessages,
      stream: true,
      temperature: 0.7,
      max_tokens: 2000,
      thinking: { type: 'disabled' },
    };

    try {
      logger.info('Custom', `Streaming ${baseUrl}/chat/completions model=${modelName}`);

      const response = await axios.post(
        `${baseUrl}/chat/completions`,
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
        buffer = lines.pop(); // keep incomplete line

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;
          const data = trimmed.slice(6);
          if (data === '[DONE]') return;

          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta;
            if (delta?.content) {
              yield { text: delta.content, done: false, platform: 'custom' };
            }
          } catch { /* skip malformed SSE line */ }
        }
      }
    } catch (err) {
      if (err instanceof AgentAPIError) throw err;
      logger.warn('Custom', `Stream error, falling back: ${err.message}`);
      // Fallback to batch
      const result = await this.chat(agentConfig, messages, sessionId);
      yield { text: result.content, done: true, platform: 'custom' };
    }
  }
}

module.exports = CustomClient;
