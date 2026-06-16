/**
 * useLiveKitVoice — React hook for LiveKit voice call integration
 *
 * Manages: room connection, microphone publish, remote audio playback,
 * data message subtitles (user_speech / agent_speech from Python agent),
 * mute toggle, call duration timer.
 *
 * Usage:
 *   const voice = useLiveKitVoice();
 *   await voice.connect(url, token, sessionId);
 *   // ... show subtitles, mute toggle, hangup ...
 *   voice.disconnect();
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import {
  Room,
  RoomEvent,
  ConnectionState,
  createLocalAudioTrack,
  LocalAudioTrack,
  Track,
} from 'livekit-client';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface TranscriptEntry {
  id: string;
  speaker: 'user' | 'agent';
  text: string;
  timestamp: number;
}

export interface VoiceLatencyEntry {
  agent_name: string;
  stt_time_ms: number;
  llm_time_ms: number;
  llm_first_token_ms: number;  // LLM time-to-first-token
  tts_time_ms: number;
  tts_first_chunk_ms: number;  // TTS time-to-first-chunk
  ttfa_ms: number;             // Time to First Audio (user stops speaking → first audio)
  total_time_ms: number;
  timestamp: number;
}

export interface VoiceCallState {
  connectionState: ConnectionState;
  transcripts: TranscriptEntry[];
  isMuted: boolean;
  error: string | null;
  callDuration: number;
  latencies: VoiceLatencyEntry[];
}

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

export function useLiveKitVoice() {
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    ConnectionState.Disconnected
  );
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [callDuration, setCallDuration] = useState(0);
  const [latencies, setLatencies] = useState<VoiceLatencyEntry[]>([]);
  const [currentAgentName, setCurrentAgentName] = useState<string>('');

  const roomRef = useRef<Room | null>(null);
  const localAudioRef = useRef<LocalAudioTrack | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioElementsRef = useRef<HTMLMediaElement[]>([]);
  // Client-side dedup: skip duplicate agent/user speech texts from dual-path publishes.
  // Cleared every 50 entries to bound memory. Primary dedup is on the Python agent side.
  const recentTextsRef = useRef<Set<string>>(new Set());

  /* ------ Timer helpers ------ */

  const startTimer = useCallback(() => {
    setCallDuration(0);
    timerRef.current = setInterval(() => {
      setCallDuration((d) => d + 1);
    }, 1000);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /* ------ Connect ------ */

  const connect = useCallback(
    async (url: string, token: string, sessionId?: string) => {
      // Reset state
      setError(null);
      setTranscripts([]);
      setIsMuted(false);
      setLatencies([]);
      setCurrentAgentName('');

      const room = new Room();
      roomRef.current = room;

      // Track connection state
      room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
        setConnectionState(state);
      });

      // Handle data messages (subtitles from Python agent)
      room.on(RoomEvent.DataReceived, (payload: Uint8Array) => {
        try {
          const data = JSON.parse(new TextDecoder().decode(payload));
          if (data.type === 'user_speech' && data.text) {
            // Client-side dedup: skip if we've seen this exact text before
            if (recentTextsRef.current.has(data.text)) return;
            recentTextsRef.current.add(data.text);
            if (recentTextsRef.current.size > 50) recentTextsRef.current.clear();
            setTranscripts((prev) => [
              ...prev,
              {
                id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                speaker: 'user',
                text: data.text,
                timestamp: Date.now(),
              },
            ]);
          } else if (data.type === 'agent_speech' && data.text) {
            // Update current agent name from data message
            if (data.agent_name) {
              setCurrentAgentName(data.agent_name);
            }
            // Streaming: if the last transcript is from the same agent, update it
            // (the agent sends accumulated text on each sentence). Otherwise add new.
            setTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.speaker === 'agent' && last.text !== data.text) {
                // Update the last agent message with the longer accumulated text
                return prev.map((t, i) =>
                  i === prev.length - 1 ? { ...t, text: data.text, timestamp: Date.now() } : t
                );
              }
              if (last && last.speaker === 'agent' && last.text === data.text) {
                // Exact duplicate, skip
                return prev;
              }
              // New agent response
              return [
                ...prev,
                {
                  id: `agt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  speaker: 'agent',
                  text: data.text,
                  timestamp: Date.now(),
                },
              ];
            });
          } else if (data.type === 'voice_latency') {
            // Update current agent name from latency data
            if (data.agent_name) {
              setCurrentAgentName(data.agent_name);
            }
            setLatencies((prev) => [
              {
                agent_name: data.agent_name || '',
                stt_time_ms: data.stt_time_ms || 0,
                llm_time_ms: data.llm_time_ms || 0,
                llm_first_token_ms: data.llm_first_token_ms || 0,
                tts_time_ms: data.tts_time_ms || 0,
                tts_first_chunk_ms: data.tts_first_chunk_ms || 0,
                ttfa_ms: data.ttfa_ms || 0,
                total_time_ms: data.total_time_ms || 0,
                timestamp: Date.now(),
              },
              ...prev,
            ].slice(0, 20)); // Keep last 20 latency entries
          }
        } catch {
          /* ignore malformed data */
        }
      });

      // Auto-play remote audio tracks
      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) {
          const el = track.attach();
          if (el) {
            audioElementsRef.current.push(el as HTMLAudioElement);
            document.body.appendChild(el);
          }
        }
      });

      // Clean up removed tracks
      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        const els = track.detach();
        if (els && els.length > 0) {
          els.forEach((el) => el.remove());
          audioElementsRef.current = audioElementsRef.current.filter(
            (e) => !els.includes(e)
          );
        }
      });

      try {
        // Create local audio track from microphone
        const localTrack = await createLocalAudioTrack();
        localAudioRef.current = localTrack;

        // Connect to LiveKit room
        await room.connect(url, token);

        // Publish microphone audio
        await room.localParticipant.publishTrack(localTrack);

        // Send session_id to Python agent so it can route to AICC backend
        if (sessionId) {
          const encoder = new TextEncoder();
          const payload = encoder.encode(
            JSON.stringify({ type: 'session_id', session_id: sessionId })
          );
          await room.localParticipant.publishData(payload, { reliable: true });
        }

        startTimer();
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : '';
        const msg = rawMsg.includes('Permission') || rawMsg.includes('NotAllowed')
          ? '麦克风权限被拒绝，请在浏览器设置中允许麦克风访问。'
          : rawMsg.includes('timeout') || rawMsg.includes('Timeout')
            ? '连接语音服务器超时，请检查网络。'
            : rawMsg.includes('network') || rawMsg.includes('connect')
              ? '无法连接到语音服务器，请检查网络后重试。'
              : rawMsg || '语音连接失败，请重试。';
        setError(msg);
        // Cleanup on failure
        room.disconnect();
        if (localAudioRef.current) {
          localAudioRef.current.stop();
          localAudioRef.current = null;
        }
      }
    },
    [startTimer]
  );

  /* ------ Disconnect ------ */

  const disconnect = useCallback(() => {
    stopTimer();

    // Stop local audio
    if (localAudioRef.current) {
      localAudioRef.current.stop();
      localAudioRef.current = null;
    }

    // Remove remote audio elements
    audioElementsRef.current.forEach((el) => el.remove());
    audioElementsRef.current = [];

    // Disconnect room
    if (roomRef.current) {
      roomRef.current.disconnect();
      roomRef.current = null;
    }

    setConnectionState(ConnectionState.Disconnected);
    setIsMuted(false);
  }, [stopTimer]);

  /* ------ Mute toggle ------ */

  const toggleMute = useCallback(() => {
    if (localAudioRef.current) {
      if (localAudioRef.current.isMuted) {
        localAudioRef.current.unmute();
        setIsMuted(false);
      } else {
        localAudioRef.current.mute();
        setIsMuted(true);
      }
    }
  }, []);

  /* ------ Cleanup on unmount ------ */

  useEffect(() => {
    return () => {
      stopTimer();
      if (localAudioRef.current) {
        localAudioRef.current.stop();
      }
      audioElementsRef.current.forEach((el) => el.remove());
      audioElementsRef.current = [];
      roomRef.current?.disconnect();
    };
  }, [stopTimer]);

  return {
    connectionState,
    transcripts,
    isMuted,
    error,
    callDuration,
    latencies,
    currentAgentName,
    connect,
    disconnect,
    toggleMute,
  } as const;
}

/** ConnectionState enum re-export for convenience */
export { ConnectionState };
