const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const db = require('../services/db');
const latencyStore = require('../services/voice-latency-store');

// GET /api/v1/monitor/sessions
router.get('/sessions', async (req, res, next) => {
  try {
    const stats = await db.getSessionStats();
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/monitor/sessions/list
router.get('/sessions/list', async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const sessions = await db.getActiveSessions(limit);
    res.json({ sessions });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/monitor/agents
router.get('/agents', async (req, res, next) => {
  try {
    const stats = await db.getAgentStats();
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/monitor/calls
router.get('/calls', async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const sessionId = req.query.session_id;
    const calls = await db.getAgentCalls(sessionId || null, limit);

    // Merge voice latency data for voice channel calls
    // Try in-memory store first (current session), fall back to persisted AgentCall fields (post-restart)
    const enriched = calls.map(call => {
      if (call.channel === 'voice') {
        const latency = latencyStore.getByCallId(call.id);
        if (latency) {
          return {
            ...call,
            voiceLatency: {
              stt_time_ms: latency.stt_time_ms,
              llm_time_ms: latency.llm_time_ms,
              llm_first_token_ms: latency.llm_first_token_ms || 0,
              tts_time_ms: latency.tts_time_ms,
              tts_first_chunk_ms: latency.tts_first_chunk_ms || 0,
              ttfa_ms: latency.ttfa_ms || 0,
              total_time_ms: latency.total_time_ms,
            },
          };
        }
        // Fallback: use persisted fields from AgentCall (survives restarts)
        if (call.totalTimeMs > 0) {
          return {
            ...call,
            voiceLatency: {
              stt_time_ms: call.sttTimeMs,
              llm_time_ms: call.llmTimeMs,
              llm_first_token_ms: call.llmFirstTokenMs || 0,
              tts_time_ms: call.ttsTimeMs,
              tts_first_chunk_ms: call.ttsFirstChunkMs || 0,
              ttfa_ms: call.ttfaMs || 0,
              total_time_ms: call.totalTimeMs,
            },
          };
        }
      }
      return call;
    });

    res.json({ calls: enriched });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/monitor/channels
router.get('/channels', async (req, res, next) => {
  try {
    const stats = await db.getChannelStats();
    res.json({ stats });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/monitor/logs/:source — tail log files for debugging
router.get('/logs/:source', async (req, res, next) => {
  try {
    const { source } = req.params;
    const lines = Math.min(parseInt(req.query.lines, 10) || 100, 500);

    const logFiles = {
      backend: path.join(__dirname, '..', 'logs', 'app.log'),
      error: path.join(__dirname, '..', 'logs', 'error.log'),
      voice: '/tmp/mimo_agent_stdout.log',
      livekit: '/tmp/livekit.log',
    };

    const filePath = logFiles[source];
    if (!filePath) {
      return res.status(400).json({
        error: { code: 'INVALID_SOURCE', message: `Unknown log source. Available: ${Object.keys(logFiles).join(', ')}` },
      });
    }

    if (!fs.existsSync(filePath)) {
      return res.json({ source, lines: 0, content: `(file not found: ${filePath})` });
    }

    // Read last N lines efficiently
    const stat = fs.statSync(filePath);
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(1024 * 64); // 64KB buffer
    let content = '';
    let bytesRead = 0;
    let lineCount = 0;
    const maxBytes = Math.min(stat.size, 1024 * 256); // Max 256KB

    // Read from end of file
    let pos = stat.size;
    while (pos > 0 && lineCount <= lines && bytesRead < maxBytes) {
      const chunkSize = Math.min(buf.length, pos);
      pos -= chunkSize;
      fs.readSync(fd, buf, 0, chunkSize, pos);
      content = buf.toString('utf8', 0, chunkSize) + content;
      lineCount = content.split('\n').length;
      bytesRead += chunkSize;
    }
    fs.closeSync(fd);

    // Trim to last N lines
    const allLines = content.split('\n');
    const tailLines = allLines.slice(-lines).join('\n');

    res.json({
      source,
      file: filePath,
      lines: tailLines.split('\n').length,
      size: stat.size,
      updated: stat.mtime.toISOString(),
      content: tailLines,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/monitor/voice-latency — Recent voice latency data
router.get('/voice-latency', async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const entries = latencyStore.getEntries(limit);
    const stats = latencyStore.getStats();
    res.json({ entries, stats });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
