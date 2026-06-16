/**
 * In-memory circular buffer for voice latency metrics.
 * Stores the most recent N entries + agentCallId-indexed map for 1:1 matching.
 *
 * On write, also persists latency fields to the AgentCall record in SQLite
 * (matched by agentCallId), so data survives process restarts.
 */

const { PrismaClient } = require('@prisma/client');

const MAX_ENTRIES = 100;
const entries = [];
const byCallId = new Map(); // agentCallId → latency entry

// Lazy Prisma instance — only created on first write
let _prisma = null;
function getPrisma() {
  if (!_prisma) {
    _prisma = new PrismaClient();
  }
  return _prisma;
}

function addEntry(data) {
  const entry = {
    ...data,
    receivedAt: new Date().toISOString(),
  };
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) {
    const removed = entries.shift();
    if (removed.agentCallId) {
      byCallId.delete(removed.agentCallId);
    }
  }
  // Index by agentCallId for 1:1 matching with AgentCall records
  if (data.agentCallId) {
    byCallId.set(data.agentCallId, entry);
  }

  // Persist to AgentCall asynchronously (fire-and-forget)
  if (data.agentCallId) {
    persistToAgentCall(data.agentCallId, entry).catch(() => {});
  }
}

async function persistToAgentCall(agentCallId, entry) {
  try {
    await getPrisma().agentCall.update({
      where: { id: agentCallId },
      data: {
        sttTimeMs: entry.stt_time_ms || 0,
        llmTimeMs: entry.llm_time_ms || 0,
        llmFirstTokenMs: entry.llm_first_token_ms || 0,
        ttsTimeMs: entry.tts_time_ms || 0,
        ttsFirstChunkMs: entry.tts_first_chunk_ms || 0,
        ttfaMs: entry.ttfa_ms || 0,
        totalTimeMs: entry.total_time_ms || 0,
      },
    });
  } catch {
    // AgentCall may not exist yet (race condition) or ID mismatch — silently skip
  }
}

function getEntries(limit = 20) {
  return entries.slice(-limit).reverse();
}

function getByCallId(agentCallId) {
  return byCallId.get(agentCallId) || null;
}

function getStats() {
  if (entries.length === 0) {
    return { count: 0, avgSttMs: 0, avgLlmMs: 0, avgTtsMs: 0, avgTotalMs: 0 };
  }
  const count = entries.length;
  const avg = (key) => Math.round(
    entries.reduce((sum, e) => sum + (e[key] || 0), 0) / count
  );
  return {
    count,
    avgSttMs: avg('stt_time_ms'),
    avgLlmMs: avg('llm_time_ms'),
    avgTtsMs: avg('tts_time_ms'),
    avgTotalMs: avg('total_time_ms'),
  };
}

module.exports = { addEntry, getEntries, getByCallId, getStats };
