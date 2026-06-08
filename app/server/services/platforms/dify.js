const axios = require('axios');
const BaseAgentClient = require('./base');
const logger = require('../logger');
const { AgentAPIError } = require('../../utils/errors');

/**
 * Dify API Client
 * Docs: https://docs.dify.ai/guides/application-orchestrate/conversation-application
 *
 * API format (from agent平台请求示例.md):
 *   POST {baseUrl}/v1/chat-messages
 *   Body: { inputs: {}, query: "...", response_mode: "blocking|streaming", conversation_id: "", user: "" }
 *   Header: Authorization: Bearer {api_key}
 *
 * Note: This client requires baseUrl to be configured per agent
 * (either through the agent's baseUrl field or platform base URL).
 */

class DifyClient extends BaseAgentClient {
  async chat(agentConfig, messages, sessionId) {
    // system prompt 由用户在 Dify 平台侧自行配置，如前端传入则透传
    const systemPrompt = agentConfig.systemPrompt || '';

    // Build messages for context: system prompt + conversation history
    const conversationMessages = messages.map(m => ({
      role: m.role === 'agent' ? 'assistant' : m.role,
      content: m.content,
    }));

    // Dify uses a single "query" field for the last user message
    // and optionally accepts conversation history via the API
    const lastUserMsg = messages.filter(m => m.role === 'user').pop();
    const query = lastUserMsg?.content || '';

    // Use agent's baseUrl or configured default
    const baseUrl = agentConfig.baseUrl || 'https://api.dify.ai';

    const body = {
      inputs: { system_prompt: systemPrompt },
      query,
      user: `aicc-user-${agentConfig.id || 'default'}`,
      response_mode: agentConfig.stream ? 'streaming' : 'blocking',
      conversation_id: '', // Dify manages conversation state server-side
    };

    try {
      logger.info('Dify', `Calling ${baseUrl}/v1/chat-messages`, { agentId: agentConfig.agentId });

      const response = await axios.post(
        `${baseUrl}/v1/chat-messages`,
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
      const content = json.answer || '';

      // If streaming, return event/answer from the stream
      // For blocking mode, json.answer contains the full response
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
}

module.exports = DifyClient;
