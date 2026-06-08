const express = require('express');
const router = express.Router();
const { validateBody } = require('../middleware/validate');
const { TestAgentBodySchema } = require('../utils/validators');
const { testAgent } = require('../services/engine');
const logger = require('../services/logger');

// GET /api/v1/agents/platforms
router.get('/platforms', (req, res) => {
  res.json({
    platforms: [
      { id: 'fastgpt', name: 'FastGPT', desc: '开源AI知识库问答系统' },
      { id: 'coze', name: '扣子 Coze', desc: '字节跳动AI Bot开发平台' },
      { id: 'bailian', name: '阿里百炼', desc: '阿里云大模型应用平台' },
      { id: 'dify', name: 'Dify', desc: '开源LLM应用开发平台' },
      { id: 'custom', name: 'Custom', desc: '兼容 OpenAI /v1/chat/completions 格式的任意API' },
    ],
  });
});

// POST /api/v1/agents/test
router.post('/test', validateBody(TestAgentBodySchema), async (req, res, next) => {
  try {
    const { platform, agentId, apiKey, baseUrl } = req.body;
    if (platform === 'custom') {
      // Custom platform: actually test the connection with a simple request
      if (!baseUrl || !baseUrl.startsWith('http')) {
        return res.json({ success: false, error: 'Custom平台需要填写有效的API地址(baseUrl)' });
      }
      if (!apiKey) {
        return res.json({ success: false, error: 'Custom平台需要填写API Key' });
      }
      // Do a real test call
      await testAgent({ platform, agentId, apiKey, baseUrl, name: 'Test' });
      return res.json({ success: true });
    }
    await testAgent({ platform, agentId, apiKey, baseUrl, name: 'Test' });
    res.json({ success: true });
  } catch (err) {
    logger.warn('AgentTest', `Test failed for ${req.body.platform}: ${err.message}`);
    res.json({ success: false, error: err.message });
  }
});

module.exports = router;
