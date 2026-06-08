/**
 * In-memory circular buffer for voice latency metrics.
 * Stores the most recent N entries + agentCallId-indexed map for 1:1 matching.
 */

const MAX_ENTRIES = 100;
const entries = [];
const byCallId = new Map(); // agentCallId → latency entry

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
