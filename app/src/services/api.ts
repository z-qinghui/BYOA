// AICC BYOA Backend API client
// Use relative path — backend serves both API and static files on same origin
const API_BASE = '';

export interface AgentConfig {
  id: string;
  name: string;
  platform: string;
  agentId: string;
  apiKey: string;
  baseUrl?: string;
  description: string;
  borderColor: string;
  systemPrompt?: string;
  role?: string;
  channels?: string[];
}

export interface ChatMessage {
  role: 'user' | 'agent' | 'system';
  content: string;
}

export interface ConfigResponse {
  session_id: string;
  qr_url: string;
  token: string;
  expire_at: number;
}

export interface SessionStatus {
  session: {
    id: string;
    channel: string;
    status: string;
    agents: AgentConfig[];
    channels: string[];
  };
  messages: Array<{
    id: string;
    role: string;
    content: string;
    timestamp: number;
  }>;
}

// ── Monitoring Types ──
export interface SessionStats {
  active: number;
  totalToday: number;
  avgResponseTime: number;
}

export interface AgentStats {
  calls: Array<{
    platform: string;
    _count: { id: number };
    _avg: { responseTime: number | null };
  }>;
  totalCalls: number;
  successCalls: number;
  successRate: number;
}

export interface AgentCall {
  id: string;
  sessionId: string;
  agentId: string;
  agentName: string;
  platform: string;
  channel: string;
  userMessage: string;
  agentResponse: string;
  responseTime: number;
  success: boolean;
  error: string | null;
  timestamp: string;
  voiceLatency?: {
    stt_time_ms: number;
    llm_time_ms: number;
    llm_first_token_ms: number;
    tts_time_ms: number;
    tts_first_chunk_ms: number;
    ttfa_ms: number;
    total_time_ms: number;
  };
}

export interface ChannelStats {
  stats: Array<{
    channel: string;
    _count: { id: number };
  }>;
}

export interface ActiveSession {
  id: string;
  userId: string;
  channel: string;
  status: string;
  agents: string;
  createdAt: string;
  updatedAt: string;
  expireAt: string;
}

/**
 * Save demo config and generate QR session
 */
export async function saveConfig(agents: AgentConfig[], channels: string[], historyConfig?: { maxMessages: number }): Promise<ConfigResponse> {
  const res = await fetch(`${API_BASE}/api/v1/demo/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ agents, channels, historyConfig }),
  });
  if (!res.ok) throw new Error(`Config failed: ${res.status}`);
  return res.json();
}

/**
 * Stream chat via SSE
 */
export function streamChat(
  sessionId: string,
  messages: ChatMessage[],
  channel: string,
  onChunk: (text: string) => void,
  onDone: () => void,
  onError: (err: string) => void,
  onAgentName?: (name: string) => void,
  onContentType?: (contentType: string) => void,
  onCardData?: (cardData: Record<string, unknown>) => void,
): () => void {
  const controller = new AbortController();

  fetch(`${API_BASE}/api/v1/agent/chat`, {
    method: 'POST',
    signal: controller.signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId, messages, channel }),
  }).then(async (res) => {
    if (!res.ok || !res.body) {
      onError(`Chat failed: ${res.status}`);
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data: ')) continue;
        const dataStr = trimmed.slice(6);
        if (dataStr === '[DONE]') { onDone(); return; }
        try {
          const data = JSON.parse(dataStr);
          if (data.error) { onError(data.error); return; }
          if (data.agentName && onAgentName) onAgentName(data.agentName);
          if (data.contentType && onContentType) onContentType(data.contentType);
          if (data.cardData && onCardData) onCardData(data.cardData);
          const content = data.choices?.[0]?.delta?.content;
          if (content) onChunk(content);
        } catch { /* ignore parse errors */ }
      }
    }
    onDone();
  }).catch((err) => {
    if (err.name !== 'AbortError') onError(err.message);
  });

  return () => controller.abort();
}

/**
 * Upgrade channel (text → voice/video)
 */
export async function upgradeChannel(sessionId: string, target: string, reason?: string) {
  const res = await fetch(`${API_BASE}/api/v1/channel/upgrade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId, target, reason }),
  });
  if (!res.ok) throw new Error(`Upgrade failed: ${res.status}`);
  return res.json();
}

/**
 * Get session status
 */
export async function getSession(sessionId: string): Promise<SessionStatus> {
  const res = await fetch(`${API_BASE}/api/v1/session/${sessionId}`);
  if (!res.ok) throw new Error(`Session not found: ${res.status}`);
  return res.json();
}

/**
 * Test agent connection
 */
export async function testAgent(platform: string, agentId: string, apiKey: string, baseUrl?: string): Promise<{ success: boolean; message?: string; error?: string }> {
  const res = await fetch(`${API_BASE}/api/v1/agents/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ platform, agentId, apiKey, baseUrl }),
  });
  if (!res.ok) throw new Error(`Test agent failed: ${res.status}`);
  return res.json();
}

// ── Monitoring APIs ──

export async function getSessionStats(): Promise<SessionStats> {
  const res = await fetch(`${API_BASE}/api/v1/monitor/sessions`);
  if (!res.ok) throw new Error(`Monitor sessions failed: ${res.status}`);
  return res.json();
}

export async function getAgentStats(): Promise<AgentStats> {
  const res = await fetch(`${API_BASE}/api/v1/monitor/agents`);
  if (!res.ok) throw new Error(`Monitor agents failed: ${res.status}`);
  return res.json();
}

export async function getAgentCalls(sessionId?: string, limit = 50): Promise<{ calls: AgentCall[] }> {
  const url = new URL(`${API_BASE}/api/v1/monitor/calls`, window.location.origin);
  if (sessionId) url.searchParams.set('session_id', sessionId);
  url.searchParams.set('limit', String(limit));
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Monitor calls failed: ${res.status}`);
  return res.json();
}

export async function getChannelStats(): Promise<ChannelStats> {
  const res = await fetch(`${API_BASE}/api/v1/monitor/channels`);
  if (!res.ok) throw new Error(`Monitor channels failed: ${res.status}`);
  return res.json();
}

export async function getActiveSessions(limit = 50): Promise<{ sessions: ActiveSession[] }> {
  const url = new URL(`${API_BASE}/api/v1/monitor/sessions/list`, window.location.origin);
  url.searchParams.set('limit', String(limit));
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Active sessions fetch failed: ${res.status}`);
  return res.json();
}

// ── Voice Latency ──

export interface VoiceLatencyEntry {
  sessionId: string;
  timestamp: string;
  stt_time_ms: number;
  llm_time_ms: number;
  llm_first_token_ms: number;
  tts_time_ms: number;
  total_time_ms: number;
  user_text: string;
  agent_reply: string;
  receivedAt: string;
}

export interface VoiceLatencyStats {
  count: number;
  avgSttMs: number;
  avgLlmMs: number;
  avgTtsMs: number;
  avgTotalMs: number;
}

export interface VoiceLatencyData {
  entries: VoiceLatencyEntry[];
  stats: VoiceLatencyStats;
}

export async function getVoiceLatency(limit = 20): Promise<VoiceLatencyData> {
  const url = new URL(`${API_BASE}/api/v1/monitor/voice-latency`, window.location.origin);
  url.searchParams.set('limit', String(limit));
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Voice latency fetch failed: ${res.status}`);
  return res.json();
}

// ── Voice Call APIs (LiveKit) ──

export interface VoiceStartResponse {
  success: boolean;
  token: string;
  room: string;
  url: string;
}

export interface VoiceStopResponse {
  success: boolean;
}

/**
 * Start a voice call session (creates LiveKit room, returns token)
 */
export async function startVoiceCall(sessionId: string): Promise<VoiceStartResponse> {
  const res = await fetch(`${API_BASE}/api/v1/voice/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: { message: `Voice start failed: ${res.status}` } }));
    throw new Error(err.error?.message || `Voice start failed: ${res.status}`);
  }
  return res.json();
}

/**
 * Stop a voice call session
 */
export async function stopVoiceCall(sessionId: string): Promise<VoiceStopResponse> {
  const res = await fetch(`${API_BASE}/api/v1/voice/stop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: { message: `Voice stop failed: ${res.status}` } }));
    throw new Error(err.error?.message || `Voice stop failed: ${res.status}`);
  }
  return res.json();
}

/* ------------------------------------------------------------------ */
/*  VAD Config (voice token server on port 3001)                      */
/* ------------------------------------------------------------------ */

const TOKEN_SERVER = 'http://localhost:3001';

export interface VadConfig {
  min_silence_duration: number;  // seconds (0.05–5.0), default 0.8
  min_speech_duration: number;   // seconds (0.05–5.0), default 0.5
  activation_threshold: number;  // VAD sensitivity (0.1–1.0), default 0.5
}

/**
 * Read current VAD configuration from the voice token server.
 */
export async function getVadConfig(): Promise<VadConfig> {
  const res = await fetch(`${TOKEN_SERVER}/api/vad`);
  if (!res.ok) {
    throw new Error(`Failed to read VAD config: ${res.status}`);
  }
  return res.json();
}

/**
 * Update VAD configuration on the voice token server.
 * The token server writes to /tmp/mimo_vad.json and restarts the agent.
 */
export async function setVadConfig(
  params: Partial<VadConfig>
): Promise<{ vad: VadConfig; agent_restarted: boolean; message?: string }> {
  const res = await fetch(`${TOKEN_SERVER}/api/vad`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(err.error || `VAD config update failed: ${res.status}`);
  }
  return res.json();
}
