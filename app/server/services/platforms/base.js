/**
 * Base class for all agent platform clients.
 * Each platform must implement the `chat` method.
 */

class BaseAgentClient {
  /**
   * @param {Object} agentConfig - Agent configuration from frontend
   * @param {Array} messages - Chat history [{ role, content }]
   * @param {string} [sessionId] - Session ID for conversation continuity
   * @returns {Promise<{ content: string, platform: string, contentType?: 'text' | 'markdown' | 'card', cardData?: object }>}
   */
  async chat(agentConfig, messages, sessionId) {
    throw new Error(`chat() not implemented for ${this.constructor.name}`);
  }
}

module.exports = BaseAgentClient;
