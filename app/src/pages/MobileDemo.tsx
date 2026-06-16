import { useState, useEffect, useRef, useCallback } from 'react'
import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { formatTime } from '../utils/time'
import {
  ChevronLeft,
  MoreHorizontal,
  Send,
  Mic,
  MicOff,
  Paperclip,
  MessageSquare,
  PhoneOff,
  Phone,
  Bot,
  CheckCircle2,
  XCircle,
  Loader2,
  Timer,
  Wifi,
  Battery,
  Signal
} from 'lucide-react'
import { streamChat, getSession, startVoiceCall, stopVoiceCall, getVadConfig, setVadConfig, type AgentConfig, type VadConfig } from '../services/api'
import { useLiveKitVoice, ConnectionState, type VoiceLatencyEntry } from '../hooks/useLiveKitVoice'
import { PageBackground } from '../components/ui/PageBackground'
import MarkdownRenderer from '../components/chat/MarkdownRenderer'

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */
type Mode = 'text' | 'voice'

interface Message {
  id: string
  sender: 'user' | 'agent'
  type: 'text' | 'card'
  content: string
  title?: string
  subtitle?: string
  timestamp: string
  contentType?: 'text' | 'markdown'
  cardData?: {
    image?: string
    actions?: Array<{ label: string; type: string; payload?: unknown }>
  }
}

interface Toast {
  id: string
  message: string
  type: 'info' | 'warning' | 'success' | 'error'
}

const QUICK_REPLIES = ['售后咨询', '产品咨询', '联系人工']

const MODE_LABELS: Record<Mode, string> = {
  text: '当前模式: 文本对话',
  voice: '当前模式: 语音通话',
}

/* ------------------------------------------------------------------ */
/*  Easing                                                             */
/* ------------------------------------------------------------------ */
const easeDefault = [0.16, 1, 0.3, 1] as [number, number, number, number]
const easeSpring = [0.34, 1.56, 0.64, 1] as [number, number, number, number]
const easeSmooth = [0.45, 0.05, 0.55, 0.95] as [number, number, number, number]

/* ================================================================== */
/*  STATUS BAR                                                        */
/* ================================================================== */
function StatusBar() {
  const [time, setTime] = useState(formatTime())

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(formatTime())
    }, 30000) // Update every 30s
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="absolute top-0 left-0 right-0 h-[54px] z-20 flex items-center justify-between px-6 pt-2 bg-[rgba(0,0,0,0.85)] backdrop-blur-[10px]">
      <span className="text-white text-[15px] font-semibold leading-none">
        {time}
      </span>
      <div className="absolute left-1/2 -translate-x-1/2 top-3 w-[126px] h-[36px] bg-black rounded-[18px]" />
      <div className="flex items-center gap-1.5">
        <Signal size={14} className="text-white" />
        <Wifi size={14} className="text-white" />
        <Battery size={14} className="text-white" />
      </div>
    </div>
  )
}

/* ================================================================== */
/*  HOME INDICATOR                                                    */
/* ================================================================== */
function HomeIndicator() {
  return (
    <div className="absolute bottom-2 left-0 right-0 z-20 flex justify-center">
      <div className="w-[134px] h-[5px] rounded-[3px] bg-[rgba(255,255,255,0.4)]" />
    </div>
  )
}

/* ================================================================== */
/*  THINKING INDICATOR — 简洁的等待状态                                 */
/* ================================================================== */
function ThinkingIndicator() {
  return (
    <div className="flex items-center gap-2 px-3.5 py-2.5 max-w-[85%]
      bg-[rgba(30,32,45,0.9)] border border-[rgba(56,248,255,0.06)] rounded-[18px_18px_18px_4px]">
      <span className="text-[#8892A8] text-[13px]">正在输入...</span>
    </div>
  )
}

  // (formatTime is now imported from ../utils/time)

/* ================================================================== */
/*  TEXT MODE - Message Bubble                                        */
/* ================================================================== */
function MessageBubble({ message, index }: { message: Message; index: number }) {
  const isUser = message.sender === 'user'

  return (
    <motion.div
      initial={{ opacity: 0, x: isUser ? 30 : -30 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, ease: easeDefault, delay: index * 0.08 }}
      className={`flex w-full ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      <div className="flex flex-col max-w-[75%]">
        {message.type === 'card' ? (
          <div className="bg-[rgba(30,32,45,0.9)] border border-[rgba(56,248,255,0.12)] rounded-2xl overflow-hidden">
            {/* Header: image or gradient placeholder */}
            {message.cardData?.image ? (
              <img
                src={message.cardData.image}
                alt={message.title || ''}
                className="w-full h-auto max-h-[200px] object-cover"
              />
            ) : (
              <div className="h-16 bg-gradient-to-r from-[#38F8FF] to-[#7B61FF] flex items-center justify-center">
                <Bot size={24} className="text-[#050508]" />
              </div>
            )}
            <div className="p-3">
              {message.title && (
                <p className="text-[#F0F2FF] text-sm font-semibold">
                  {message.title}
                </p>
              )}
              {message.subtitle && (
                <p className="text-[#8892A8] text-xs mt-1">
                  {message.subtitle}
                </p>
              )}
              <p className="text-[#F0F2FF] text-xs mt-2">
                {message.content}
              </p>
              {/* Action buttons */}
              {message.cardData?.actions && message.cardData.actions.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {message.cardData.actions.map((action, i) => (
                    <button
                      key={i}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                        bg-[rgba(56,248,255,0.08)] border border-[rgba(56,248,255,0.2)] text-[#38F8FF]
                        hover:bg-[rgba(56,248,255,0.15)] hover:border-[rgba(56,248,255,0.4)]"
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            className={`px-3.5 py-2.5 ${
              isUser
                ? 'bg-gradient-to-r from-[#38F8FF] to-[#2BC5D9] text-[#050508] rounded-[18px_18px_4px_18px]'
                : 'bg-[rgba(30,32,45,0.9)] border border-[rgba(56,248,255,0.08)] text-[#F0F2FF] rounded-[18px_18px_18px_4px]'
            }`}
            style={{ fontFamily: 'Inter, sans-serif', fontSize: 15, lineHeight: 1.5 }}
          >
            {isUser
              ? message.content
              : message.contentType === 'markdown'
                ? <MarkdownRenderer content={message.content} />
                : message.content
            }
          </div>
        )}
        <span
          className={`text-[10px] mt-1 ${isUser ? 'text-[rgba(5,5,8,0.6)] text-right' : 'text-[#4A5068]'}`}
         
        >
          {message.timestamp}
        </span>
      </div>
    </motion.div>
  )
}

/* ================================================================== */
/*  TEXT MODE                                                         */
/* ================================================================== */
function TextMode() {
  const [messages, setMessages] = useState<Message[]>([])
  const [inputValue, setInputValue] = useState('')
  const [showTyping, setShowTyping] = useState(false)
  const [isStreaming, setIsStreaming] = useState(false)
  const [currentAgentName, setCurrentAgentName] = useState<string | null>(null)
  const [transferLabel, setTransferLabel] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<(() => void) | null>(null)

  // Get session ID from URL hash (HashRouter: #/demo?sid=xxx)
  const hash = window.location.hash
  const queryIdx = hash.indexOf('?')
  const urlParams = queryIdx > 0 ? new URLSearchParams(hash.slice(queryIdx + 1)) : new URLSearchParams()
  const sessionId = urlParams.get('sid') || urlParams.get('cfg') || 'demo_session'

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, showTyping])

  // Send message to backend API
  const handleSend = useCallback(() => {
    const text = inputValue.trim()
    if (!text || isStreaming) return

    // Add user message
    const userMsg: Message = {
      id: `u_${Date.now()}`,
      sender: 'user',
      type: 'text',
      content: text,
      timestamp: formatTime()
    }
    setMessages(prev => [...prev, userMsg])
    setInputValue('')
    setShowTyping(true)
    setIsStreaming(true)

    // Build chat history for API
    const history: Array<{ role: 'user' | 'agent' | 'system'; content: string }> = messages.filter(m => m.type === 'text').map(m => ({
      role: (m.sender === 'user' ? 'user' : 'agent') as 'user' | 'agent',
      content: m.content
    }))
    history.push({ role: 'user' as const, content: text })

    // Call backend SSE API
    let agentText = ''
    let hasReceivedChunk = false
    const agentId = `a_${Date.now()}`
    let msgContentType: Message['contentType'] = 'text'

    abortRef.current = streamChat(
      sessionId,
      history,
      'text',
      (chunk) => {
        // 第一个 chunk 到达时，隐藏"思考中"指示器
        if (!hasReceivedChunk) {
          hasReceivedChunk = true
          setShowTyping(false)
        }
        agentText += chunk
        setMessages(prev => {
          const existing = prev.find(m => m.id === agentId)
          if (existing) {
            return prev.map(m => m.id === agentId ? { ...m, content: agentText } : m)
          }
          return [...prev, {
            id: agentId,
            sender: 'agent',
            type: 'text',
            content: agentText,
            contentType: msgContentType,
            timestamp: formatTime()
          }]
        })
      },
      () => { setIsStreaming(false) },
      (err) => {
        console.error('[Chat] Backend unavailable:', err)
        setIsStreaming(false)
        setShowTyping(false)
        setMessages(prev => [...prev, {
          id: `err_${Date.now()}`,
          sender: 'agent',
          type: 'text',
          content: '抱歉，服务暂时不可用，请稍后重试。',
          timestamp: formatTime()
        }])
      },
      (agentName) => {
        // Agent switched — show transfer indicator
        if (agentName && agentName !== currentAgentName) {
          setCurrentAgentName(agentName)
          setTransferLabel(`已转接至【${agentName}】`)
          // Auto-hide transfer label after 3s
          window.setTimeout(() => setTransferLabel(null), 3000)
        }
      },
      (contentType) => {
        // Backend signals rich content — update the running agent message
        msgContentType = contentType as Message['contentType']
        setMessages(prev => prev.map(m => m.id === agentId ? { ...m, contentType: msgContentType } : m))
      },
      (cardData) => {
        // Backend sends structured card data
        setMessages(prev => [...prev, {
          id: `card_${Date.now()}`,
          sender: 'agent',
          type: 'card',
          content: (cardData.content as string) || '',
          title: cardData.title as string,
          subtitle: cardData.subtitle as string,
          cardData: cardData as Message['cardData'],
          timestamp: formatTime()
        }])
      }
    )
  }, [inputValue, isStreaming, messages, sessionId])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="flex flex-col h-full"
    >
      {/* Header */}
      <div className="shrink-0 h-14 bg-[rgba(10,10,18,0.95)] backdrop-blur-[12px] flex items-center justify-between px-4 z-10">
        <ChevronLeft size={20} className="text-[#8892A8] cursor-pointer" />
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-gradient-to-r from-[#38F8FF] to-[#7B61FF] flex items-center justify-center">
            <span className="text-[#050508] text-xs font-semibold">A</span>
          </div>
          <div className="flex flex-col items-start">
            <span className="text-[#F0F2FF] text-[15px] font-semibold leading-tight">
              AICC 智能客服
            </span>
            <div className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00E5A0]" />
              <span className="text-[#00E5A0] text-[11px]">在线</span>
            </div>
          </div>
        </div>
        <MoreHorizontal size={20} className="text-[#8892A8] cursor-pointer" />
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-3 scrollbar-apple">
        {/* Agent transfer indicator */}
        <AnimatePresence>
          {transferLabel && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              transition={{ duration: 0.3, ease: easeSpring }}
              className="flex justify-center"
            >
              <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-[rgba(56,248,255,0.1)] border border-[rgba(56,248,255,0.2)] text-[#38F8FF]">
                {transferLabel}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
        {messages.map((msg, i) => (
          <MessageBubble key={msg.id} message={msg} index={i} />
        ))}
        {showTyping && (
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex justify-start"
          >
            <ThinkingIndicator />
          </motion.div>
        )}
      </div>

      {/* Quick Replies */}
      <div className="shrink-0 flex gap-2 px-4 py-2 overflow-x-auto scrollbar-apple">
        {QUICK_REPLIES.map((label) => (
          <button
            key={label}
            onClick={() => { setInputValue(label); }}
            className="shrink-0 px-3.5 py-1.5 bg-[rgba(56,248,255,0.06)] border border-[rgba(56,248,255,0.12)] rounded-2xl text-[#38F8FF] text-xs active:scale-95 transition-transform"
           
          >
            {label}
          </button>
        ))}
      </div>

      {/* Input Area */}
      <div className="shrink-0 h-[60px] bg-[rgba(10,10,18,0.95)] backdrop-blur-[12px] border-t border-[rgba(56,248,255,0.06)] flex items-center px-3 gap-2">
        <Paperclip size={22} className="text-[#4A5068] shrink-0" />
        <div className="flex-1 relative">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="输入消息..."
            disabled={isStreaming}
            className="w-full bg-[rgba(30,32,45,0.8)] rounded-full px-4 py-2.5 text-[#F0F2FF] text-[15px] placeholder:text-[#4A5068] outline-none border border-transparent focus:border-[rgba(56,248,255,0.2)] transition-colors disabled:opacity-50"
           
          />
        </div>
        <motion.button
          whileTap={{ scale: 0.9 }}
          className="w-9 h-9 rounded-full bg-[#0F1119] flex items-center justify-center shrink-0"
        >
          <Mic size={22} className="text-[#4A5068]" />
        </motion.button>
        <AnimatePresence>
          {inputValue.trim() && (
            <motion.button
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleSend}
              disabled={isStreaming}
              className="w-9 h-9 rounded-full bg-gradient-to-r from-[#38F8FF] to-[#2BC5D9] flex items-center justify-center shrink-0 disabled:opacity-50"
            >
              <Send size={18} className="text-[#050508]" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

/* ================================================================== */
/*  VOICE MODE - Ring Pulse (isolated for perf)                       */
/* ================================================================== */
const RingPulse = React.memo(function RingPulse({ isActive }: { isActive: boolean }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      {[0, 1, 2, 3].map((i) => (
        <motion.div
          key={i}
          className="absolute rounded-full border"
          style={{
            width: 60 + i * 30,
            height: 60 + i * 30,
            borderColor: isActive ? 'rgba(0,229,160,0.3)' : 'rgba(56,248,255,0.3)',
            borderWidth: 1.5
          }}
          animate={{
            scale: [0.6, 2.2],
            opacity: [0.6, 0]
          }}
          transition={{
            duration: 2.5,
            repeat: Infinity,
            delay: i * 0.5,
            ease: easeSmooth
          }}
        />
      ))}
    </div>
  )
})

/* ================================================================== */
/*  VOICE MODE                                                         */
/* ================================================================== */
function VoiceMode({ sessionId, agents, onHangup, onError, onLatenciesChange }: { sessionId: string; channels: string[]; agents: AgentConfig[]; onHangup: () => void; onError: (message: string) => void; onLatenciesChange?: (latencies: VoiceLatencyEntry[]) => void }) {
  const voice = useLiveKitVoice()
  const [callState, setCallState] = useState<'idle' | 'connecting' | 'connected' | 'disconnecting'>('idle')
  const [showHangupConfirm, setShowHangupConfirm] = useState(false)
  const [vadExpanded, setVadExpanded] = useState(false)
  const [vadConfig, setVadConfigLocal] = useState<VadConfig>({
    min_silence_duration: 0.8,
    min_speech_duration: 0.5,
    activation_threshold: 0.5,
  })
  const [vadSaving, setVadSaving] = useState(false)
  const subtitleScrollRef = useRef<HTMLDivElement>(null)

  // Load VAD config on mount
  useEffect(() => {
    getVadConfig()
      .then(setVadConfigLocal)
      .catch(() => { /* token server may not be running */ })
  }, [])

  // Debounced save: apply after slider stops moving for 600ms
  const vadSaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const handleVadChange = useCallback((key: keyof VadConfig, value: number) => {
    setVadConfigLocal(prev => ({ ...prev, [key]: value }))
    setVadSaving(true)
    clearTimeout(vadSaveTimer.current)
    vadSaveTimer.current = setTimeout(async () => {
      try {
        await setVadConfig({ [key]: value })
      } catch {
        /* token server unreachable */
      } finally {
        setVadSaving(false)
      }
    }, 600)
  }, [])

  // Use dynamic agent name from voice hook (from backend via LiveKit data message),
  // fall back to first configured agent if no dynamic name available yet.
  const agentDisplayName = voice.currentAgentName || (agents.length > 0 ? agents[0].name : 'AICC 客服助手')

  // Report latencies to parent for rendering outside the phone frame
  useEffect(() => {
    onLatenciesChange?.(voice.latencies)
  }, [voice.latencies, onLatenciesChange])

  // Auto-scroll subtitles
  useEffect(() => {
    if (subtitleScrollRef.current) {
      subtitleScrollRef.current.scrollTop = subtitleScrollRef.current.scrollHeight
    }
  }, [voice.transcripts])

  // Sync hook connection state → local callState
  useEffect(() => {
    if (voice.connectionState === ConnectionState.Connected) {
      setCallState('connected')
    } else if (voice.connectionState === ConnectionState.Disconnected) {
      if (callState === 'connected' || callState === 'disconnecting') {
        setCallState('idle')
      }
    }
  }, [voice.connectionState])

  // Start call: get token from backend → connect to LiveKit
  const handleCall = useCallback(async () => {
    setCallState('connecting')
    try {
      const res = await startVoiceCall(sessionId)
      await voice.connect(res.url, res.token, sessionId)
    } catch (err) {
      console.error('[Voice] Failed to start call:', err)
      const msg = err instanceof Error ? err.message : '语音服务连接失败，请检查网络后重试。'
      onError(msg)
      setCallState('idle')
    }
  }, [sessionId, voice, onError])

  // Hangup: disconnect LiveKit → notify backend → switch mode
  const handleHangup = useCallback(async () => {
    setCallState('disconnecting')
    voice.disconnect()
    try {
      await stopVoiceCall(sessionId)
    } catch {
      // best-effort
    }
    setCallState('idle')
    onHangup()
  }, [sessionId, voice, onHangup])

  // Format call duration as mm:ss
  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
      className="flex flex-col h-full relative"
    >
      {/* Top Bar */}
      <div className="shrink-0 h-14 bg-[rgba(10,10,18,0.95)] backdrop-blur-[12px] flex items-center justify-center px-4 z-10">
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-2">
            <div className="flex flex-col">
              <span className="text-[#F0F2FF] text-[15px] font-semibold leading-tight">
                {agentDisplayName}
              </span>
              <span className="text-xs">
                {callState === 'idle' && (
                  <span className="text-[#8892A8]">准备就绪</span>
                )}
                {callState === 'connecting' && (
                  <span className="text-[#38F8FF]">正在连接...</span>
                )}
                {callState === 'connected' && (
                  <span className="text-[#00E5A0]">
                    通话中 · {formatDuration(voice.callDuration)}
                  </span>
                )}
                {callState === 'disconnecting' && (
                  <span className="text-[#8892A8]">正在挂断...</span>
                )}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Center Area: Ring Pulse (idle/connecting) or Subtitles (connected) */}
      <div className="flex-1 flex flex-col relative overflow-hidden">
        {callState === 'idle' && (
          <div className="flex-1 flex flex-col items-center justify-center relative gap-6">
            <RingPulse isActive={false} />
            <p className="text-[#8892A8] text-xs text-center px-8 leading-relaxed">
              点击呼叫按钮开始与 <span className="text-[#38F8FF]">{agentDisplayName}</span> 语音通话
              <br />
              <span className="text-[#4A5068]">需要授权麦克风权限</span>
            </p>
            {voice.error && (
              <div className="mx-4 p-2 bg-[rgba(255,71,87,0.1)] border border-[rgba(255,71,87,0.2)] rounded-lg text-[#FF4757] text-xs text-center">
                {voice.error}
              </div>
            )}

            {/* VAD Settings Toggle */}
            <button
              onClick={() => setVadExpanded(!vadExpanded)}
              className="relative z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[rgba(123,97,255,0.06)] border border-[rgba(123,97,255,0.12)] text-[10px] text-[#7B61FF]/70 hover:text-[#7B61FF] hover:border-[rgba(123,97,255,0.25)] transition-colors"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>
              VAD 参数 {vadExpanded ? '▲' : '▼'}
            </button>

            <AnimatePresence>
              {vadExpanded && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="w-full px-4 overflow-hidden"
                >
                  <div className="p-3 rounded-xl bg-[rgba(10,10,18,0.85)] border border-[rgba(123,97,255,0.12)] space-y-3">
                    {/* min_silence_duration */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#8892A8]">静音检测时长</span>
                        <span className="text-[#38F8FF] font-mono">{vadConfig.min_silence_duration.toFixed(2)}s</span>
                      </div>
                      <input
                        type="range" min="0.1" max="3.0" step="0.05"
                        value={vadConfig.min_silence_duration}
                        onChange={e => handleVadChange('min_silence_duration', parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-[#7B61FF] appearance-none bg-[rgba(123,97,255,0.15)] rounded-full [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-[#7B61FF] [&::-webkit-slider-thumb]:rounded-full"
                      />
                      <p className="text-[9px] text-[#4A5068]">静音超过此时长判定为说话结束。越大越不容易断句</p>
                    </div>

                    {/* min_speech_duration */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#8892A8]">最短语音时长</span>
                        <span className="text-[#38F8FF] font-mono">{vadConfig.min_speech_duration.toFixed(2)}s</span>
                      </div>
                      <input
                        type="range" min="0.1" max="3.0" step="0.05"
                        value={vadConfig.min_speech_duration}
                        onChange={e => handleVadChange('min_speech_duration', parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-[#7B61FF] appearance-none bg-[rgba(123,97,255,0.15)] rounded-full [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-[#7B61FF] [&::-webkit-slider-thumb]:rounded-full"
                      />
                      <p className="text-[9px] text-[#4A5068]">低于此时长的声音被忽略。越大越能过滤短噪音</p>
                    </div>

                    {/* activation_threshold */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#8892A8]">VAD 灵敏度</span>
                        <span className="text-[#38F8FF] font-mono">{vadConfig.activation_threshold.toFixed(2)}</span>
                      </div>
                      <input
                        type="range" min="0.1" max="1.0" step="0.05"
                        value={vadConfig.activation_threshold}
                        onChange={e => handleVadChange('activation_threshold', parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-[#7B61FF] appearance-none bg-[rgba(123,97,255,0.15)] rounded-full [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-[#7B61FF] [&::-webkit-slider-thumb]:rounded-full"
                      />
                      <p className="text-[9px] text-[#4A5068]">语音激活阈值。越小越容易触发语音检测</p>
                    </div>

                    {vadSaving && (
                      <p className="text-[10px] text-[#38F8FF]/60 text-center animate-pulse">正在保存配置...</p>
                    )}
                    <div className="flex items-center justify-center gap-1.5 mt-2 px-3 py-2 rounded-lg bg-[rgba(0,229,160,0.06)] border border-[rgba(0,229,160,0.15)]">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#00E5A0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                      <p className="text-[10px] text-[#00E5A0]/80 text-center">
                        参数已自动保存，<span className="text-[#00E5A0] font-medium">下次通话生效</span>
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {callState === 'connecting' && (
          <div className="flex-1 flex items-center justify-center relative">
            <RingPulse isActive={true} />
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: [1, 1.05, 1] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              className="relative z-10 w-20 h-20 rounded-full bg-gradient-to-r from-[#38F8FF] to-[#7B61FF] flex items-center justify-center"
              style={{ boxShadow: '0 0 40px rgba(56,248,255,0.4)' }}
            >
              <Loader2 size={32} className="text-[#050508] animate-spin" />
            </motion.div>
            <p
              className="absolute bottom-20 text-[#8892A8] text-sm"

            >
              正在建立语音连接...
            </p>
            {voice.error && (
              <p className="absolute bottom-10 text-[#FF4757] text-xs">
                {voice.error}
              </p>
            )}
          </div>
        )}

        {callState === 'connected' && (
          <>
            {/* Audio level indicator */}
            <div className="shrink-0 flex items-center justify-center gap-[3px] h-8 px-4">
              {Array.from({ length: 12 }).map((_, i) => (
                <motion.div
                  key={i}
                  className="w-[3px] rounded-full bg-[#00E5A0]"
                  animate={{
                    height: voice.isMuted ? 4 : [6 + Math.sin(i * 0.8) * 3, 18 + Math.random() * 14, 8 + Math.cos(i * 0.6) * 5, 14 + Math.random() * 10, 6 + Math.sin(i * 0.8) * 3],
                    opacity: voice.isMuted ? 0.2 : [0.4, 0.9, 0.6, 0.85, 0.4],
                  }}
                  transition={{
                    duration: 0.7 + Math.random() * 0.4,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: i * 0.08,
                  }}
                />
              ))}
            </div>
            {/* Subtitles */}
            <div ref={subtitleScrollRef} className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-3 scrollbar-apple">
              {voice.transcripts.length === 0 && (
                <div className="flex-1 flex items-center justify-center">
                  <p className="text-[#4A5068] text-sm">
                    开始说话，实时字幕将显示在这里
                  </p>
                </div>
              )}
              {voice.transcripts.map((entry) => (
                <motion.div
                  key={entry.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className={`flex ${entry.speaker === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed ${
                      entry.speaker === 'user'
                        ? 'bg-gradient-to-r from-[#38F8FF]/20 to-[#2BC5D9]/10 border border-[rgba(56,248,255,0.15)] text-[#38F8FF] rounded-br-sm'
                        : 'bg-[rgba(123,97,255,0.08)] border border-[rgba(123,97,255,0.12)] text-[#C8B8FF] rounded-bl-sm'
                    }`}
                  >
                    <span className="text-[10px] opacity-50 block mb-0.5">
                      {entry.speaker === 'user' ? '我' : agentDisplayName}
                    </span>
                    {entry.text}
                  </div>
                </motion.div>
              ))}
              {voice.error && (
                <div className="mx-4 p-2 bg-[rgba(255,71,87,0.1)] border border-[rgba(255,71,87,0.2)] rounded-lg text-[#FF4757] text-xs text-center">
                  {voice.error}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Bottom Controls */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: easeDefault }}
        className="shrink-0 flex items-center justify-center gap-8 pb-8 relative"
      >
        {/* Mute button (only in connected state) */}
        <AnimatePresence>
          {callState === 'connected' && (
            <motion.button
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: easeSpring }}
              whileTap={{ scale: 0.9 }}
              onClick={() => voice.toggleMute()}
              className="flex flex-col items-center gap-1.5"
            >
              <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 ${
                voice.isMuted
                  ? 'bg-[rgba(255,71,87,0.2)] border border-[rgba(255,71,87,0.4)]'
                  : 'bg-[rgba(56,248,255,0.1)] border border-[rgba(56,248,255,0.2)]'
              }`}>
                {voice.isMuted ? (
                  <MicOff size={20} className="text-[#FF4757]" />
                ) : (
                  <Mic size={20} className="text-[#38F8FF]" />
                )}
              </div>
              <span className="text-[#8892A8] text-[10px]">
                {voice.isMuted ? '已静音' : '静音'}
              </span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Primary action button */}
        {callState === 'idle' && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            whileTap={{ scale: 0.9 }}
            onClick={handleCall}
            className="flex flex-col items-center gap-1.5"
          >
            <div className="w-16 h-16 rounded-full bg-gradient-to-r from-[#00E5A0] to-[#38F8FF] flex items-center justify-center shadow-[0_0_30px_rgba(0,229,160,0.3)]">
              <Phone size={28} className="text-[#050508]" />
            </div>
            <span className="text-[#8892A8] text-[10px]">呼叫</span>
          </motion.button>
        )}

        {callState === 'connecting' && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            whileTap={{ scale: 0.9 }}
            onClick={handleHangup}
            className="flex flex-col items-center gap-1.5"
          >
            <div className="w-16 h-16 rounded-full bg-[#FF4757] flex items-center justify-center shadow-[0_0_20px_rgba(255,71,87,0.3)]">
              <PhoneOff size={28} className="text-white" />
            </div>
            <span className="text-[#8892A8] text-[10px]">取消</span>
          </motion.button>
        )}

        {/* Hangup (connected) — with confirmation */}
        {callState === 'connected' && !showHangupConfirm && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setShowHangupConfirm(true)}
            className="flex flex-col items-center gap-1.5"
          >
            <div className="w-16 h-16 rounded-full bg-[#FF4757] flex items-center justify-center shadow-[0_0_30px_rgba(255,71,87,0.4)]">
              <PhoneOff size={28} className="text-white" />
            </div>
            <span className="text-[#8892A8] text-[10px]">挂断</span>
          </motion.button>
        )}

        {/* Hangup confirmation */}
        <AnimatePresence>
          {showHangupConfirm && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="absolute inset-x-0 -top-28 flex flex-col items-center gap-3"
            >
              <p className="text-[#F0F2FF] text-sm">确认挂断通话？</p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowHangupConfirm(false)}
                  className="px-5 py-2 rounded-full bg-[rgba(56,248,255,0.1)] border border-[rgba(56,248,255,0.2)] text-[#38F8FF] text-sm font-medium hover:bg-[rgba(56,248,255,0.15)] transition-colors"
                >
                  继续通话
                </button>
                <button
                  onClick={handleHangup}
                  className="px-5 py-2 rounded-full bg-[#FF4757] text-white text-sm font-medium hover:bg-[#FF3555] transition-colors"
                >
                  确认挂断
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  )
}

/* ================================================================== */
/*  LATENCY PANEL — 全链路耗时展示（手机右侧）                            */
/* ================================================================== */
const LATENCY_COLORS = { asr: '#FF6B6B', llm: '#38F8FF', tts: '#7B61FF', total: '#00E5A0' }

function LatencyPanel({ latencies }: { latencies: VoiceLatencyEntry[] }) {
  if (latencies.length === 0) return null

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, ease: easeDefault }}
      className="w-[290px] shrink-0"
    >
      <div className="bg-[rgba(10,10,18,0.7)] backdrop-blur-[24px] border border-[rgba(56,248,255,0.08)] rounded-2xl shadow-[0_0_40px_rgba(56,248,255,0.04)] p-4 max-h-[812px] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-[rgba(56,248,255,0.08)]">
          <div className="flex items-center gap-2">
            <Timer size={14} className="text-[#7B61FF]" />
            <span className="text-[12px] text-[#F0F2FF] font-semibold">全链路耗时</span>
          </div>
          <span className="text-[10px] text-[#4A5068] font-mono">{latencies.length} 轮</span>
        </div>

        {/* Round list */}
        <div className="flex-1 overflow-y-auto space-y-2 scrollbar-apple">
          {latencies.slice(0, 20).map((entry, i) => {
            const t = entry.total_time_ms || 1
            const sttPct = Math.max(Math.round((entry.stt_time_ms / t) * 100), 1)
            const llmPct = Math.max(Math.round((entry.llm_time_ms / t) * 100), 1)
            const ttsPct = Math.max(100 - sttPct - llmPct, 1)
            const firstChunk = entry.tts_first_chunk_ms || 0

            return (
              <div key={i} className="p-2 rounded-lg bg-[rgba(10,10,18,0.4)] border border-[rgba(123,97,255,0.08)]">
                {/* Round header */}
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9px] text-[#4A5068] font-mono">#{latencies.length - i}</span>
                  <span className="text-[10px] font-mono font-semibold" style={{
                    color: entry.ttfa_ms < 800 ? '#00E5A0' : entry.ttfa_ms < 1500 ? '#38F8FF' : entry.ttfa_ms < 2500 ? '#FFB020' : '#FF4757'
                  }}>
                    {entry.ttfa_ms > 0 ? entry.ttfa_ms : entry.total_time_ms}ms
                    {entry.ttfa_ms > 0 && <span className="text-[8px] text-[#4A5068] ml-1">TTFA</span>}
                  </span>
                </div>

                {/* Stacked bar */}
                <div className="h-2 bg-[rgba(56,248,255,0.06)] rounded-full overflow-hidden flex mb-1">
                  <div style={{ width: `${sttPct}%`, background: LATENCY_COLORS.asr }} className="h-full" title={`ASR: ${entry.stt_time_ms}ms`} />
                  <div style={{ width: `${llmPct}%`, background: LATENCY_COLORS.llm }} className="h-full" title={`LLM: ${entry.llm_time_ms}ms`} />
                  <div style={{ width: `${ttsPct}%`, background: LATENCY_COLORS.tts }} className="h-full" title={`TTS: ${entry.tts_time_ms}ms`} />
                </div>

                {/* Breakdown text */}
                <div className="flex items-center justify-between text-[8px] font-mono">
                  <span style={{ color: LATENCY_COLORS.asr }}>ASR {entry.stt_time_ms}ms</span>
                  <span style={{ color: LATENCY_COLORS.llm }}>
                    LLM {entry.llm_time_ms}ms
                    {entry.llm_first_token_ms > 0 && <span className="text-[#4A5068]"> (首token{entry.llm_first_token_ms}ms)</span>}
                  </span>
                  <span style={{ color: LATENCY_COLORS.tts }}>
                    TTS {entry.tts_time_ms}ms
                    {firstChunk > 0 && <span className="text-[#4A5068]"> (首包{firstChunk}ms)</span>}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </motion.div>
  )
}

/* ================================================================== */
function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: (id: string) => void }) {
  useEffect(() => {
    const t = setTimeout(() => onRemove(toast.id), 3000)
    return () => clearTimeout(t)
  }, [toast.id, onRemove])

  const borderColor =
    toast.type === 'error' ? 'border-l-[#FF4757]' :
    toast.type === 'warning' ? 'border-l-[#FFB020]' :
    toast.type === 'success' ? 'border-l-[#00E5A0]' :
    'border-l-[#38F8FF]'

  return (
    <motion.div
      initial={{ opacity: 0, y: -60, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -60, scale: 0.95 }}
      transition={{ duration: 0.4, ease: easeSpring }}
      className={`bg-[rgba(10,10,18,0.95)] backdrop-blur-[16px] border-l-4 ${borderColor} rounded-lg px-4 py-3 shadow-[0_8px_32px_rgba(0,0,0,0.4)] flex items-center gap-3 min-w-[280px]`}
    >
      {toast.type === 'success' && <CheckCircle2 size={18} className="text-[#00E5A0] shrink-0" />}
      {toast.type === 'info' && <Loader2 size={18} className="text-[#38F8FF] shrink-0 animate-spin" />}
      {toast.type === 'warning' && <span className="text-[#FFB020] text-lg shrink-0">!</span>}
      {toast.type === 'error' && <XCircle size={18} className="text-[#FF4757] shrink-0" />}
      <span className="text-[#F0F2FF] text-sm">{toast.message}</span>
    </motion.div>
  )
}

/* ================================================================== */
/*  MAIN: MobileDemo Page                                              */
/* ================================================================== */
export default function MobileDemo() {
  const [mode, setMode] = useState<Mode>('text')
  const [toasts, setToasts] = useState<Toast[]>([])
  const [permissionModal, setPermissionModal] = useState<{ type: 'mic' | 'camera'; show: boolean }>({ type: 'mic', show: false })
  const [channels, setChannels] = useState<string[]>(['text', 'voice'])
  const [agents, setAgents] = useState<AgentConfig[]>([])
  const [voiceLatencies, setVoiceLatencies] = useState<VoiceLatencyEntry[]>([])

  // Parse session ID from URL hash (shared across all modes)
  const hash = window.location.hash
  const queryIdx = hash.indexOf('?')
  const urlParams = queryIdx > 0 ? new URLSearchParams(hash.slice(queryIdx + 1)) : new URLSearchParams()
  const sessionId = urlParams.get('sid') || urlParams.get('cfg') || 'demo_session'

  // Parse channels from URL (cfg mode: base64 encoded JSON payload)
  useEffect(() => {
    const cfg = urlParams.get('cfg')
    if (cfg) {
      try {
        const decoded = decodeURIComponent(atob(cfg))
        const payload = JSON.parse(decoded)
        if (payload.channels && Array.isArray(payload.channels)) {
          setChannels(payload.channels)
        }
      } catch {
        // ignore parse errors, fallback to default
      }
      return
    }
    const sid = urlParams.get('sid')
    if (sid) {
      getSession(sid)
        .then((res) => {
          if (res.session.channels && res.session.channels.length > 0) {
            setChannels(res.session.channels)
          }
          if (res.session.agents && res.session.agents.length > 0) {
            setAgents(res.session.agents)
          }
        })
        .catch(() => {
          // fallback to default
        })
    }
  }, [])

  const addToast = useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = Date.now().toString() + Math.random().toString(36).slice(2)
    setToasts((prev) => [...prev, { id, message, type }])
  }, [])

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const switchMode = useCallback((newMode: Mode) => {
    if (newMode === mode) return

    setMode(newMode)

    if (newMode === 'voice') {
      addToast('已为您切换至语音通话，请授权麦克风')
      setPermissionModal({ type: 'mic', show: true })
    } else if (newMode === 'text') {
      addToast('已切换至文本对话模式')
    }
  }, [mode, addToast])

  /* Keyboard shortcuts */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === '1') switchMode('text')
      if (e.key === '2') switchMode('voice')
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [switchMode])

  const handleHangup = useCallback(() => {
    switchMode('text')
  }, [switchMode])

  // Filter mode buttons based on configured channels
  const allModeButtons: { mode: Mode; icon: React.ReactNode; label: string }[] = [
    { mode: 'text', icon: <MessageSquare size={16} />, label: '文本模式' },
    { mode: 'voice', icon: <Mic size={16} />, label: '语音模式' }
  ]
  const modeButtons = allModeButtons.filter((btn) => channels.includes(btn.mode))

  // Auto-switch to first available channel if current mode is not allowed
  useEffect(() => {
    if (!channels.includes(mode) && channels.length > 0) {
      setMode(channels[0] as Mode)
    }
  }, [channels, mode])

  return (
    <div className="min-h-[100dvh] bg-[#050508] relative overflow-hidden flex flex-col items-center">
      <PageBackground variant="demo" />

      {/* Main Content */}
      <div className="relative z-10 flex flex-col items-center w-full px-4 pt-6 pb-12">
        {/* Mode Switcher */}
        <motion.div
          initial={{ opacity: 0, y: -15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: easeDefault }}
          className="flex items-center gap-3 mb-2"
        >
          {modeButtons.map((btn, i) => (
            <motion.button
              key={btn.mode}
              initial={{ opacity: 0, y: -15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1, duration: 0.5, ease: easeDefault }}
              whileTap={{ scale: 0.98 }}
              onClick={() => switchMode(btn.mode)}
              className={`relative flex items-center gap-2 px-7 py-3 rounded-[10px] text-sm font-medium transition-all duration-300 cursor-pointer ${
                mode === btn.mode
                  ? 'bg-gradient-to-r from-[rgba(56,248,255,0.15)] to-[rgba(123,97,255,0.1)] border border-[rgba(56,248,255,0.4)] text-[#F0F2FF] shadow-[0_0_20px_rgba(56,248,255,0.1)]'
                  : 'bg-[rgba(10,10,18,0.6)] border border-[rgba(56,248,255,0.1)] text-[#8892A8] hover:border-[rgba(56,248,255,0.25)] hover:bg-[rgba(56,248,255,0.08)]'
              }`}
             
            >
              {btn.icon}
              {btn.label}
            </motion.button>
          ))}
        </motion.div>

        {/* Mode Indicator Dot */}
        <div className="relative h-4 w-[200px] mb-2">
          <motion.div
            className="absolute top-1 w-1.5 h-1.5 rounded-full bg-[#38F8FF] shadow-[0_0_8px_rgba(56,248,255,0.5)]"
            animate={{
              x: modeButtons.length === 1 ? 75 :
                (modeButtons.findIndex(b => b.mode === mode) === 0 ? 44 : 106)
            }}
            transition={{ duration: 0.3, ease: easeSpring }}
          />
        </div>

        {/* Current Mode Label */}
        <motion.p
          key={mode}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-[#4A5068] text-xs mb-8"
         
        >
          {MODE_LABELS[mode]}
        </motion.p>

        {/* iPhone Frame + Latency Panel */}
        <div className="flex items-start justify-center gap-6">
        {/* iPhone Frame */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: easeDefault, delay: 0.2 }}
          whileHover={{ scale: 1.01 }}
          className="relative transition-all duration-400"
          style={{
            width: 375,
            height: 812,
            borderRadius: 48,
            border: '12px solid #1C1C1E',
            boxShadow:
              '0 0 0 1px rgba(255,255,255,0.05), 0 25px 80px rgba(0,0,0,0.6), 0 0 60px rgba(56,248,255,0.04)',
            overflow: 'hidden',
            background: '#000000'
          }}
        >
          {/* Screen Content */}
          <div className="w-full h-full bg-[#050508] relative overflow-hidden" style={{ borderRadius: 36 }}>
            <StatusBar />

            {/* Mode Screens */}
            <div className="absolute inset-0 pt-[54px] pb-[13px]">
              <AnimatePresence mode="wait">
                {mode === 'text' && <TextMode key="text" />}
                {mode === 'voice' && <VoiceMode key="voice" sessionId={sessionId} channels={channels} agents={agents} onHangup={handleHangup} onError={(msg) => addToast(msg, 'error')} onLatenciesChange={setVoiceLatencies} />}
              </AnimatePresence>
            </div>

            {/* Toast Container (inside phone) */}
            <div className="absolute top-16 left-0 right-0 z-50 flex flex-col items-center gap-2 px-4 pointer-events-none">
              <AnimatePresence>
                {toasts.map((toast) => (
                  <div key={toast.id} className="pointer-events-auto">
                    <ToastItem toast={toast} onRemove={removeToast} />
                  </div>
                ))}
              </AnimatePresence>
            </div>

            {/* Permission Modal */}
            <AnimatePresence>
              {permissionModal.show && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-40 flex items-center justify-center bg-[rgba(0,0,0,0.6)]"
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ ease: easeSpring }}
                    className="bg-[rgba(10,10,18,0.7)] backdrop-blur-[24px] border border-[rgba(56,248,255,0.08)] rounded-2xl shadow-[0_0_40px_rgba(56,248,255,0.04),inset_0_1px_0_rgba(255,255,255,0.02)] p-6 mx-6 max-w-[280px] w-full"
                  >
                    <p className="text-[#F0F2FF] text-base font-semibold text-center mb-1">
                      {permissionModal.type === 'mic' ? '请授权麦克风权限' : '请授权摄像头权限'}
                    </p>
                    <p className="text-[#8892A8] text-sm text-center mb-5">
                      {permissionModal.type === 'mic'
                        ? '需要麦克风权限以进行语音通话'
                        : '需要摄像头权限以进行视频通话'}
                    </p>
                    <div className="flex gap-3">
                      <button
                        onClick={() => setPermissionModal({ type: 'mic', show: false })}
                        className="flex-1 py-2.5 rounded-lg bg-transparent border border-[rgba(56,248,255,0.3)] text-[#38F8FF] text-sm font-medium hover:bg-[rgba(56,248,255,0.1)] transition-colors"
                       
                      >
                        取消
                      </button>
                      <button
                        onClick={() => setPermissionModal({ type: 'mic', show: false })}
                        className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-[#38F8FF] to-[#7B61FF] text-[#050508] text-sm font-semibold hover:shadow-[0_0_20px_rgba(56,248,255,0.3)] transition-shadow"
                       
                      >
                        允许
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <HomeIndicator />
          </div>
        </motion.div>

        {/* Voice latency panel — outside phone, on the right */}
        {mode === 'voice' && <LatencyPanel latencies={voiceLatencies} />}
        </div>
      </div>
    </div>
  )
}


