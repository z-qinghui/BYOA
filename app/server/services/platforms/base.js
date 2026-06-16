/**
 * Base class for all agent platform clients.
 * Each platform must implement the `chat` method.
 * Platforms that support streaming should also implement `chatStream`.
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

  /**
   * Streaming variant of chat() — yields text chunks as they arrive.
   * Default implementation: falls back to chat() and yields the full content at once.
   * Subclasses should override this for true SSE streaming.
   *
   * @yields {{ text: string, done: boolean }}
   */
  async *chatStream(agentConfig, messages, sessionId) {
    const result = await this.chat(agentConfig, messages, sessionId);
    yield { text: result.content, done: true, platform: result.platform, contentType: result.contentType };
  }
}

module.exports = BaseAgentClient;
