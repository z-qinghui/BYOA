const axios = require('axios');
const BaseAgentClient = require('./base');
const logger = require('../logger');
const { AgentAPIError } = require('../../utils/errors');

/**
 * Dify API Client
 * Docs: https://docs.dify.ai/guides/application-orchestrate/conversation-application
 *
 * API format:
 *   POST {baseUrl}/v1/chat-messages
 *   Body: { inputs: {}, query: "...", response_mode: "blocking|streaming", conversation_id: "", user: "" }
 *   Header: Authorization: Bearer {api_key}
 *
 * SSE streaming format:
 *   event: message
 *   data: {"event":"message","answer":"...","created_at":...}
 */

class DifyClient extends BaseAgentClient {
  _buildBody(agentConfig, messages, responseMode) {
    const systemPrompt = agentConfig.systemPrompt || '';
    const lastUserMsg = messages.filter(m => m.role === 'user').pop();
    const query = lastUserMsg?.content || '';
    const baseUrl = agentConfig.baseUrl || 'https://api.dify.ai';

    return {
      url: `${baseUrl}/v1/chat-messages`,
      body: {
        inputs: { system_prompt: systemPrompt },
        query,
        user: `aicc-user-${agentConfig.id || 'default'}`,
        response_mode: responseMode,
        conversation_id: '',
      },
    };
  }

  async chat(agentConfig, messages, sessionId) {
    const { url, body } = this._buildBody(agentConfig, messages, 'blocking');

    try {
      logger.info('Dify', `Calling ${url}`, { agentId: agentConfig.agentId });

      const response = await axios.post(url, body, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${agentConfig.apiKey}`,
        },
        timeout: 15000,
      });

      const content = response.data?.answer || '';
      return { content, platform: 'dify', contentType: 'markdown' };
    } catch (err) {
      if (err instanceof AgentAPIError) throw err;
      if (err.code === 'ECONNABORTED') {
        throw new AgentAPIError('Dify API timeout (15s)', 'dify');
      }
      if (err.response) {
        const detail = err.response.data?.message || err.response.statusText;
        throw new AgentAPIError(`Dify API error ${err.response.status}: ${detail}`, 'dify');
      }
      throw new AgentAPIError(`Dify request failed: ${err.message}`, 'dify');
    }
  }

  /**
   * Streaming variant — Dify SSE format:
   *   event: message
   *   data: {"event":"message","answer":"chunk text",...}
   */
  async *chatStream(agentConfig, messages, sessionId) {
    const { url, body } = this._buildBody(agentConfig, messages, 'streaming');

    try {
      logger.info('Dify', `Streaming ${url}`);

      const response = await axios.post(url, body, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${agentConfig.apiKey}`,
        },
        timeout: 30000,
        responseType: 'stream',
      });

      let buffer = '';
      for await (const chunk of response.data) {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          // Dify SSE: "data: {...}" lines (ignore "event:" lines)
          if (!trimmed || !trimmed.startsWith('data: ')) continue;

          try {
            const parsed = JSON.parse(trimmed.slice(6));
            if (parsed.event === 'message' && parsed.answer) {
              yield { text: parsed.answer, done: false, platform: 'dify' };
            }
            if (parsed.event === 'message_end') {
              return;
            }
          } catch { /* skip malformed */ }
        }
      }
    } catch (err) {
      if (err instanceof AgentAPIError) throw err;
      logger.warn('Dify', `Stream error, falling back: ${err.message}`);
      const result = await this.chat(agentConfig, messages, sessionId);
      yield { text: result.content, done: true, platform: 'dify' };
    }
  }
}

module.exports = DifyClient;
