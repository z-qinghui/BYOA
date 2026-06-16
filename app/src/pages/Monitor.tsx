import { useState, useEffect, useCallback } from 'react'
import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import { formatDateTimeSeconds } from '../utils/time'
import {
  Activity,
  Users,
  Phone,
  TrendingUp,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Mic,
  Video,
  Bot,
  Clock,
  Timer,
  RefreshCw,
  Wifi,
  AlertCircle,
  FileText,
  User,
  Zap,
  X,
  Loader2,
  ExternalLink,
} from 'lucide-react'
import {
  getSessionStats,
  getAgentStats,
  getAgentCalls,
  getChannelStats,
  getActiveSessions,
  type SessionStats,
  type AgentStats,
  type AgentCall,
  type ChannelStats,
  type ActiveSession,
} from '../services/api'
import { PageBackground } from '../components/ui/PageBackground'
import { GlassCard } from '../components/ui/GlassCard'
import Navbar from '../components/Navbar'

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface DashboardData {
  sessions: SessionStats | null
  agents: AgentStats | null
  calls: AgentCall[]
  channels: ChannelStats | null
}

/* ------------------------------------------------------------------ */
/*  Easing                                                             */
/* ------------------------------------------------------------------ */

const easeDefault = [0.16, 1, 0.3, 1] as [number, number, number, number]

/* ================================================================== */
/*  STAT CARD                                                          */
/* ================================================================== */

function StatCard({
  icon: Icon,
  label,
  value,
  color,
  delay = 0,
  onClick,
}: {
  icon: LucideIcon
  label: string
  value: string | number
  color: string
  delay?: number
  onClick?: () => void
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: easeDefault }}
    >
      <GlassCard
        variant="accent"
        accentColor={color}
        className={`p-5 ${onClick ? 'cursor-pointer hover:brightness-110 hover:border-[rgba(56,248,255,0.25)] transition-all' : ''}`}
        onClick={onClick}
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] text-[#4A5068] uppercase tracking-wider font-mono">
              {label}
            </p>
            <p className="text-2xl font-semibold mt-1 text-[#F0F2FF] font-body">
              {value}
            </p>
          </div>
          <div
            className="w-10 h-10 rounded-lg flex items-center justify-center"
            style={{ background: `${color}18` }}
          >
            <Icon size={20} style={{ color }} />
          </div>
        </div>
      </GlassCard>
    </motion.div>
  )
}

/* ================================================================== */
/*  PLATFORM BAR CHART (Simple CSS)                                    */
/* ================================================================== */

function PlatformBarChart({ agents }: { agents: AgentStats | null }) {
  if (!agents?.calls?.length) {
    return (
      <GlassCard variant="default" className="p-6 flex items-center justify-center h-[200px]">
        <p className="text-[#4A5068] text-sm">暂无数据</p>
      </GlassCard>
    )
  }

  const maxCount = Math.max(...agents.calls.map(c => c._count.id))

  return (
    <GlassCard variant="default" className="p-6">
      <h3 className="text-sm font-semibold text-[#F0F2FF] mb-4">
        Agent 平台调用分布
      </h3>
      <div className="space-y-3">
        {agents.calls.map((call, i) => (
          <div key={call.platform}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-[#8892A8] capitalize">
                {call.platform}
              </span>
              <span className="text-xs text-[#F0F2FF]">
                {call._count.id} 次 / {Math.round(call._avg.responseTime || 0)}ms
              </span>
            </div>
            <div className="h-2 bg-[rgba(56,248,255,0.08)] rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${(call._count.id / maxCount) * 100}%` }}
                transition={{ duration: 0.8, delay: 0.3 + i * 0.1, ease: easeDefault }}
                className="h-full rounded-full"
                style={{
                  background: i === 0 ? '#38F8FF' : i === 1 ? '#7B61FF' : i === 2 ? '#00E5A0' : '#FFB020',
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  )
}

/* ================================================================== */
/*  CHANNEL DISTRIBUTION                                               */
/* ================================================================== */

function ChannelDistribution({ channels }: { channels: ChannelStats | null }) {
  if (!channels?.stats?.length) {
    return (
      <GlassCard variant="default" className="p-6 flex items-center justify-center h-[200px]">
        <p className="text-[#4A5068] text-sm">暂无数据</p>
      </GlassCard>
    )
  }

  const total = channels.stats.reduce((sum, s) => sum + s._count.id, 0)

  const channelColors: Record<string, string> = {
    text: '#38F8FF',
    voice: '#7B61FF',
    video: '#00E5A0',
  }

  const channelIcons: Record<string, LucideIcon> = {
    text: MessageSquare,
    voice: Mic,
    video: Video,
  }

  return (
    <GlassCard variant="default" className="p-6">
      <h3 className="text-sm font-semibold text-[#F0F2FF] mb-4">
        渠道分布
      </h3>
      <div className="space-y-3">
        {channels.stats.map((stat, i) => {
          const Icon = channelIcons[stat.channel] || Activity
          const color = channelColors[stat.channel] || '#38F8FF'
          const pct = total > 0 ? Math.round((stat._count.id / total) * 100) : 0

          return (
            <div key={stat.channel} className="flex items-center gap-3">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: `${color}15` }}
              >
                <Icon size={16} style={{ color }} />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-[#8892A8]">
                    {stat.channel === 'text' ? '文本' : stat.channel === 'voice' ? '语音' : '视频'}
                  </span>
                  <span className="text-xs text-[#F0F2FF]">
                    {stat._count.id} ({pct}%)
                  </span>
                </div>
                <div className="h-1.5 bg-[rgba(56,248,255,0.08)] rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.8, delay: 0.3 + i * 0.1, ease: easeDefault }}
                    className="h-full rounded-full"
                    style={{ background: color }}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </GlassCard>
  )
}

/* ================================================================== */
/*  CALLS TABLE (Full Log)                                              */
/* ================================================================== */

const PLATFORM_COLORS: Record<string, string> = {
  fastgpt: '#38F8FF',
  coze: '#7B61FF',
  bailian: '#00E5A0',
  dify: '#FFB020',
  custom: '#FFB020',
}

function CallsTable({ calls }: { calls: AgentCall[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const truncate = (text: string, max = 60) =>
    text && text.length > max ? text.slice(0, max) + '…' : text

  const formatTime = (ts: string) => {
    try {
      return formatDateTimeSeconds(ts)
    } catch {
      return ts
    }
  }

  return (
    <GlassCard variant="default" className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <FileText size={16} className="text-[#38F8FF]" />
          <h3 className="text-sm font-semibold text-[#F0F2FF]">
            调用日志
          </h3>
          <span className="text-[11px] text-[#4A5068] font-mono">
            ({calls.length} 条记录)
          </span>
        </div>
      </div>
      {calls.length === 0 ? (
        <div className="flex items-center justify-center h-[100px]">
          <p className="text-[#4A5068] text-sm">暂无调用记录</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px]">
            <thead>
              <tr className="border-b border-[rgba(56,248,255,0.08)]">
                <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider pb-3 pr-3 w-[70px]">时间</th>
                <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider pb-3 pr-3 w-[80px]">Agent</th>
                <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider pb-3 pr-3 w-[60px]">平台</th>
                <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider pb-3 pr-3 w-[45px]">渠道</th>
                <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider pb-3 pr-3 w-[90px]">会话ID</th>
                <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider pb-3 pr-3 w-[90px]">调用ID</th>
                <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider pb-3 pr-3 w-[120px]">用户输入</th>
                <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider pb-3 pr-3 w-[140px]">Agent 输出</th>
                <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider pb-3 pr-3 w-[55px]">耗时</th>
                <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider pb-3 w-[55px]">状态</th>
              </tr>
            </thead>
            <tbody>
              {calls.map((call, i) => {
                const isExpanded = expandedId === call.id
                const color = PLATFORM_COLORS[call.platform] || '#38F8FF'
                return (
                  <React.Fragment key={call.id}>
                    {/* ── Main row ── */}
                    <motion.tr
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03, duration: 0.3 }}
                      className={`border-b border-[rgba(56,248,255,0.04)] group cursor-pointer ${isExpanded ? 'bg-[rgba(56,248,255,0.03)]' : ''}`}
                      onClick={() => setExpandedId(isExpanded ? null : call.id)}
                    >
                      <td className="py-2.5 pr-3 align-top">
                        <span className="text-[11px] text-[#8892A8] font-mono whitespace-nowrap">
                          {formatTime(call.timestamp)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <div className="flex items-center gap-1.5">
                          <Bot size={13} style={{ color }} />
                          <span className="text-xs text-[#F0F2FF] whitespace-nowrap">{call.agentName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap"
                          style={{ background: `${color}15`, color, border: `1px solid ${color}30` }}
                        >
                          {call.platform}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap"
                          style={{
                            background: call.channel === 'voice' ? 'rgba(123,97,255,0.12)' : 'rgba(56,248,255,0.10)',
                            color: call.channel === 'voice' ? '#7B61FF' : '#38F8FF',
                            border: `1px solid ${call.channel === 'voice' ? 'rgba(123,97,255,0.25)' : 'rgba(56,248,255,0.20)'}`,
                          }}
                        >
                          {call.channel === 'voice' ? '语音' : '文本'}
                        </span>
                        {call.channel === 'voice' && call.voiceLatency && (
                          <span title="含语音延迟数据" className="inline ml-1 align-middle">
                            <Timer size={10} className="text-[#7B61FF]" />
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <span
                          className="text-[10px] text-[#4A5068] font-mono whitespace-nowrap hover:text-[#38F8FF] transition-colors"
                          title={`Session: ${call.sessionId}`}
                          onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(call.sessionId).catch(() => {}) }}
                        >
                          {call.sessionId?.slice(0, 10)}…
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <span
                          className="text-[10px] text-[#4A5068] font-mono whitespace-nowrap hover:text-[#7B61FF] transition-colors"
                          title={`Call: ${call.id}`}
                          onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(call.id).catch(() => {}) }}
                        >
                          {call.id?.slice(0, 10)}…
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <span className="text-xs text-[#8892A8] max-w-[140px] truncate block" title={call.userMessage}>
                          {truncate(call.userMessage) || <span className="text-[#4A5068] italic">—</span>}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <span className="text-xs text-[#8892A8] max-w-[160px] truncate block" title={call.agentResponse}>
                          {truncate(call.agentResponse) || <span className="text-[#4A5068] italic">—</span>}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <span className="text-[11px] text-[#8892A8] font-mono whitespace-nowrap" title={call.channel === 'voice' && call.voiceLatency ? '全链路耗时 (ASR+LLM+TTS)' : call.channel === 'voice' ? 'LLM响应耗时（不含ASR/TTS）' : '交互总耗时'}>
                          {call.channel === 'voice' && call.voiceLatency
                            ? `${call.voiceLatency.total_time_ms}ms`
                            : `${call.responseTime}ms`
                          }
                        </span>
                      </td>
                      <td className="py-2.5 align-top">
                        {call.success ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#00E5A0] whitespace-nowrap">
                            <CheckCircle2 size={12} /> 成功
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#FF4757] whitespace-nowrap">
                            <XCircle size={12} /> 失败
                          </span>
                        )}
                      </td>
                    </motion.tr>

                    {/* ── Inline expanded detail row ── */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.tr
                          key={`detail-${call.id}`}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="border-b border-[rgba(56,248,255,0.06)]"
                        >
                          <td colSpan={10} className="p-0">
                            <motion.div
                              initial={{ height: 0 }}
                              animate={{ height: 'auto' }}
                              exit={{ height: 0 }}
                              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                              className="overflow-hidden"
                            >
                              <div className="px-4 py-3 mx-2 my-1 rounded-xl bg-[rgba(10,10,18,0.5)] border border-[rgba(56,248,255,0.08)]">
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                  {/* User Input */}
                                  <div>
                                    <div className="flex items-center gap-1.5 mb-2">
                                      <User size={12} className="text-[#7B61FF]" />
                                      <span className="text-[11px] text-[#7B61FF] uppercase tracking-wider">用户输入</span>
                                    </div>
                                    <p className="text-[13px] text-[#E0E4FF] leading-relaxed whitespace-pre-wrap break-words">
                                      {call.userMessage || <span className="text-[#4A5068] italic">无</span>}
                                    </p>
                                  </div>
                                  {/* Agent Output */}
                                  <div>
                                    <div className="flex items-center gap-1.5 mb-2">
                                      <Zap size={12} className="text-[#00E5A0]" />
                                      <span className="text-[11px] text-[#00E5A0] uppercase tracking-wider">Agent 输出</span>
                                    </div>
                                    <p className="text-[13px] text-[#E0E4FF] leading-relaxed whitespace-pre-wrap break-words">
                                      {call.agentResponse || <span className="text-[#4A5068] italic">无</span>}
                                    </p>
                                  </div>
                                </div>

                                {/* Meta — full identifiers */}
                                <div className="mt-3 pt-3 border-t border-[rgba(56,248,255,0.06)] space-y-1.5">
                                  <div className="flex items-center gap-4 text-[11px] font-mono flex-wrap">
                                    <span className="text-[#4A5068]">会话ID:</span>
                                    <span
                                      className="text-[#38F8FF] cursor-pointer hover:underline"
                                      title="点击复制"
                                      onClick={() => navigator.clipboard.writeText(call.sessionId).catch(() => {})}
                                    >
                                      {call.sessionId}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-4 text-[11px] font-mono flex-wrap">
                                    <span className="text-[#4A5068]">调用ID:</span>
                                    <span
                                      className="text-[#7B61FF] cursor-pointer hover:underline"
                                      title="点击复制"
                                      onClick={() => navigator.clipboard.writeText(call.id).catch(() => {})}
                                    >
                                      {call.id}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-4 text-[11px] text-[#4A5068] font-mono flex-wrap">
                                    <span>渠道: {call.channel === 'voice' ? '语音' : '文本'}</span>
                                    <span>耗时: {call.channel === 'voice' && call.voiceLatency ? `${call.voiceLatency.total_time_ms}ms (全链路)` : `${call.responseTime}ms`}</span>
                                    {call.error && (
                                      <span className="text-[#FF4757]">错误: {call.error}</span>
                                    )}
                                  </div>
                                </div>

                                {/* Voice latency breakdown — ASR-LLM-TTS 全链路耗时分析 */}
                                {call.channel === 'voice' && (
                                  <div className="mt-3 p-3 rounded-lg bg-[rgba(10,10,18,0.5)] border border-[rgba(123,97,255,0.12)]">
                                    <div className="flex items-center gap-1.5 mb-3">
                                      <Timer size={12} className="text-[#7B61FF]" />
                                      <span className="text-[11px] text-[#7B61FF] uppercase tracking-wider">
                                        语音全链路耗时
                                      </span>
                                      {call.voiceLatency && (
                                        <span className="text-[9px] text-[#4A5068] ml-auto">
                                          用户开口 → 听到回复
                                        </span>
                                      )}
                                    </div>

                                    {call.voiceLatency ? (
                                      <>
                                        {/* TTFA — hero metric */}
                                        {(() => {
                                          const ttfa = call.voiceLatency.ttfa_ms || 0
                                          if (ttfa <= 0) return null
                                          let level: { label: string; color: string; bg: string; border: string }
                                          if (ttfa < 800) {
                                            level = { label: '优秀', color: '#00E5A0', bg: 'rgba(0,229,160,0.08)', border: 'rgba(0,229,160,0.25)' }
                                          } else if (ttfa < 1500) {
                                            level = { label: '良好', color: '#38F8FF', bg: 'rgba(56,248,255,0.06)', border: 'rgba(56,248,255,0.2)' }
                                          } else if (ttfa < 2500) {
                                            level = { label: '可接受', color: '#FFB020', bg: 'rgba(255,176,32,0.06)', border: 'rgba(255,176,32,0.2)' }
                                          } else {
                                            level = { label: '需优化', color: '#FF4757', bg: 'rgba(255,71,87,0.06)', border: 'rgba(255,71,87,0.2)' }
                                          }
                                          return (
                                            <div className="mb-3 p-2.5 rounded-lg text-center" style={{ background: level.bg, border: `1px solid ${level.border}` }}>
                                              <p className="text-[9px] uppercase tracking-wider mb-0.5" style={{ color: level.color }}>
                                                首字响应时长 (TTFA) · <span className="font-semibold">{level.label}</span>
                                              </p>
                                              <p className="text-2xl font-mono font-bold" style={{ color: level.color }}>
                                                {ttfa}<span className="text-sm ml-0.5">ms</span>
                                              </p>
                                              <p className="text-[8px] text-[#4A5068] mt-1">
                                                用户说完 → 听到第一个字（ASR {call.voiceLatency.stt_time_ms} + LLM {call.voiceLatency.llm_time_ms} + TTS首包 {call.voiceLatency.tts_first_chunk_ms}）
                                              </p>
                                              <div className="flex justify-center gap-3 mt-1.5 text-[7px] text-[#4A5068]">
                                                <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-[#00E5A0] mr-0.5" />优秀 &lt;800</span>
                                                <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-[#38F8FF] mr-0.5" />良好 &lt;1500</span>
                                                <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-[#FFB020] mr-0.5" />可接受 &lt;2500</span>
                                                <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-[#FF4757] mr-0.5" />需优化 ≥2500</span>
                                              </div>
                                            </div>
                                          )
                                        })()}

                                        {/* Latency metric cards */}
                                        <div className="grid grid-cols-4 gap-2 mb-3">
                                          {[
                                            { label: 'ASR', desc: '语音识别', value: call.voiceLatency.stt_time_ms, color: '#FF6B6B' },
                                            { label: 'LLM', desc: '大模型推理', value: call.voiceLatency.llm_time_ms, subValue: call.voiceLatency.llm_first_token_ms, subLabel: '首token', color: '#38F8FF' },
                                            { label: 'TTS', desc: '语音合成', value: call.voiceLatency.tts_time_ms, subValue: call.voiceLatency.tts_first_chunk_ms, subLabel: '首包', color: '#7B61FF' },
                                            { label: '总计', desc: 'TTS播放完毕', value: call.voiceLatency.total_time_ms, color: '#00E5A0' },
                                          ].map((item) => (
                                            <div key={item.label} className="text-center p-2 rounded bg-[rgba(10,10,18,0.4)]">
                                              <p className="text-[9px] text-[#4A5068] mb-0.5">{item.label}</p>
                                              <p className="text-xs font-mono font-semibold" style={{ color: item.color }}>
                                                {item.value}<span className="text-[9px]">ms</span>
                                              </p>
                                              {item.subValue != null && item.subValue > 0 && (
                                                <p className="text-[8px] font-mono" style={{ color: `${item.color}99` }}>
                                                  {item.subLabel}: {item.subValue}ms
                                                </p>
                                              )}
                                              <p className="text-[8px] text-[#4A5068] mt-0.5 leading-tight">{item.desc}</p>
                                            </div>
                                          ))}
                                        </div>

                                        {/* Stacked progress bar */}
                                        {(() => {
                                          const total = call.voiceLatency.total_time_ms || 1
                                          const sttPct = Math.round((call.voiceLatency.stt_time_ms / total) * 100)
                                          const llmPct = Math.round((call.voiceLatency.llm_time_ms / total) * 100)
                                          const ttsPct = Math.max(100 - sttPct - llmPct, 1)
                                          const segments = [
                                            { pct: Math.max(sttPct, 1), color: '#FF6B6B', label: 'ASR', ms: call.voiceLatency.stt_time_ms },
                                            { pct: Math.max(llmPct, 1), color: '#38F8FF', label: 'LLM', ms: call.voiceLatency.llm_time_ms },
                                            { pct: Math.max(ttsPct, 1), color: '#7B61FF', label: 'TTS', ms: call.voiceLatency.tts_time_ms },
                                          ]
                                          const firstChunk = call.voiceLatency.tts_first_chunk_ms || 0
                                          return (
                                            <>
                                              <div className="h-3 bg-[rgba(56,248,255,0.06)] rounded-full overflow-hidden flex mb-2">
                                                {segments.map((seg) => (
                                                  <div
                                                    key={seg.label}
                                                    style={{ width: `${seg.pct}%`, background: seg.color }}
                                                    className="h-full transition-all duration-300"
                                                    title={`${seg.label}: ${seg.ms}ms (${seg.pct}%)`}
                                                  />
                                                ))}
                                              </div>
                                              <div className="flex gap-3 text-[9px] text-[#4A5068]">
                                                {segments.map((seg) => (
                                                  <span key={seg.label} className="flex items-center gap-1">
                                                    <span className="w-2 h-2 rounded-full inline-block" style={{ background: seg.color }} />
                                                    {seg.label}: {seg.ms}ms ({seg.pct}%)
                                                  </span>
                                                ))}
                                                {firstChunk > 0 && (
                                                  <span className="flex items-center gap-1">
                                                    <span className="w-2 h-2 rounded-full inline-block bg-[#B794F4]" />
                                                    TTS首包: {firstChunk}ms
                                                  </span>
                                                )}
                                              </div>
                                            </>
                                          )
                                        })()}

                                        {/* Latency assessment */}
                                        {(() => {
                                          const total = call.voiceLatency.total_time_ms
                                          let level: { label: string; color: string; icon: string }
                                          if (total < 1000) {
                                            level = { label: '响应迅速，用户体验优秀', color: '#00E5A0', icon: '🟢' }
                                          } else if (total < 2000) {
                                            level = { label: '响应可接受，建议关注瓶颈节点', color: '#FFB020', icon: '🟡' }
                                          } else {
                                            level = { label: '延迟较高，需排查各节点耗时', color: '#FF4757', icon: '🔴' }
                                          }
                                          return (
                                            <div className="mt-3 pt-2 border-t border-[rgba(123,97,255,0.08)] flex items-center gap-2">
                                              <span className="text-[10px] text-[#4A5068]">响应体验评估:</span>
                                              <span className="text-[10px] font-medium" style={{ color: level.color }}>
                                                {level.icon} {level.label}
                                              </span>
                                            </div>
                                          )
                                        })()}
                                      </>
                                    ) : (
                                      <div className="text-center py-3">
                                        <p className="text-[11px] text-[#4A5068]">
                                          暂无 ASR-LLM-TTS 延迟数据
                                        </p>
                                        <p className="text-[9px] text-[#4A5068] mt-1">
                                          Python voice agent 未上报或延迟数据尚未生成
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          </td>
                        </motion.tr>
                      )}
                    </AnimatePresence>
                  </React.Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Expanded detail panel removed — now inline per-row above */}
    </GlassCard>
  )
}

/* ================================================================== */
/*  Active Sessions Dialog                                              */
/* ================================================================== */

const CHANNEL_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  text:  { label: '文本', color: '#38F8FF', bg: 'rgba(56,248,255,0.10)' },
  voice: { label: '语音', color: '#7B61FF', bg: 'rgba(123,97,255,0.12)' },
  video: { label: '视频', color: '#00E5A0', bg: 'rgba(0,229,160,0.10)' },
}

function parseAgentNames(agentsJson: string): string {
  try {
    const parsed = JSON.parse(agentsJson)
    const arr = Array.isArray(parsed) ? parsed : (parsed.agents || [])
    if (arr.length === 0) return '--'
    return arr.map((a: { name?: string }) => a.name || 'Unknown').join(', ')
  } catch {
    return '--'
  }
}

function ActiveSessionsDialog({
  sessions,
  loading,
  onClose,
}: {
  sessions: ActiveSession[]
  loading: boolean
  onClose: () => void
}) {
  const formatTime = (ts: string) => {
    try {
      return formatDateTimeSeconds(ts)
    } catch {
      return ts
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.6)] p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="bg-[rgba(10,10,18,0.7)] backdrop-blur-[24px] border border-[rgba(56,248,255,0.08)] rounded-2xl shadow-[0_0_40px_rgba(56,248,255,0.04),inset_0_1px_0_rgba(255,255,255,0.02)] w-full max-w-[900px] max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[rgba(56,248,255,0.08)]">
          <div className="flex items-center gap-2">
            <Users size={18} className="text-[#38F8FF]" />
            <h2 className="text-base font-semibold text-[#F0F2FF]">活跃会话列表</h2>
            <span className="text-[11px] text-[#4A5068] font-mono">
              ({sessions.length} 个会话)
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[rgba(56,248,255,0.08)] transition-colors"
          >
            <X size={18} className="text-[#4A5068]" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={24} className="text-[#38F8FF] animate-spin" />
              <span className="ml-3 text-sm text-[#8892A8]">加载中...</span>
            </div>
          ) : sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16">
              <Activity size={32} className="text-[#4A5068] mb-3" />
              <p className="text-sm text-[#4A5068]">暂无活跃会话</p>
            </div>
          ) : (
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="border-b border-[rgba(56,248,255,0.06)] sticky top-0 bg-[rgba(10,10,18,0.85)] backdrop-blur-[12px]">
                  <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider px-6 py-3 w-[200px]">会话 ID</th>
                  <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider px-6 py-3 w-[70px]">渠道</th>
                  <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider px-6 py-3 w-[180px]">Agent 名称</th>
                  <th className="text-left text-[11px] text-[#4A5068] uppercase tracking-wider px-6 py-3 w-[150px]">创建时间</th>
                  <th className="text-center text-[11px] text-[#4A5068] uppercase tracking-wider px-6 py-3 w-[80px]">操作</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session, i) => {
                  const channelCfg = CHANNEL_CONFIG[session.channel] || CHANNEL_CONFIG.text
                  const agentNames = parseAgentNames(session.agents)
                  const truncatedId = session.id.length > 16
                    ? `${session.id.slice(0, 16)}...`
                    : session.id

                  return (
                    <motion.tr
                      key={session.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03, duration: 0.25 }}
                      className="border-b border-[rgba(56,248,255,0.04)] hover:bg-[rgba(56,248,255,0.03)] transition-colors"
                    >
                      <td className="px-6 py-3">
                        <span
                          className="text-xs text-[#38F8FF] font-mono cursor-pointer hover:underline"
                          title="点击复制"
                          onClick={() => navigator.clipboard.writeText(session.id).catch(() => {})}
                        >
                          {truncatedId}
                        </span>
                      </td>
                      <td className="px-6 py-3">
                        <span
                          className="text-[10px] px-2 py-0.5 rounded font-medium whitespace-nowrap"
                          style={{
                            background: channelCfg.bg,
                            color: channelCfg.color,
                            border: `1px solid ${channelCfg.color}30`,
                          }}
                        >
                          {channelCfg.label}
                        </span>
                      </td>
                      <td className="px-6 py-3">
                        <span className="text-xs text-[#8892A8]" title={agentNames}>
                          {agentNames.length > 30 ? `${agentNames.slice(0, 30)}...` : agentNames}
                        </span>
                      </td>
                      <td className="px-6 py-3">
                        <span className="text-[11px] text-[#8892A8] font-mono whitespace-nowrap">
                          {formatTime(session.createdAt)}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-center">
                        <a
                          href={`#/demo?sid=${session.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200"
                          style={{
                            background: 'rgba(56,248,255,0.08)',
                            color: '#38F8FF',
                            border: '1px solid rgba(56,248,255,0.2)',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'rgba(56,248,255,0.15)'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'rgba(56,248,255,0.08)'
                          }}
                        >
                          <ExternalLink size={12} />
                          继续
                        </a>
                      </td>
                    </motion.tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-[rgba(56,248,255,0.08)]">
          <span className="text-[10px] text-[#4A5068]">
            点击会话 ID 可复制，点击"继续"在新标签页中打开会话
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs text-[#8892A8] border border-[rgba(56,248,255,0.12)] hover:border-[rgba(56,248,255,0.3)] hover:text-[#F0F2FF] transition-colors"
          >
            关闭
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

/* ================================================================== */
/*  MAIN: Monitor Page                                                 */
/* ================================================================== */

export default function Monitor() {
  const [data, setData] = useState<DashboardData>({
    sessions: null,
    agents: null,
    calls: [],
    channels: null,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date())
  const [dialogOpen, setDialogOpen] = useState(false)
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(false)

  const handleOpenActiveSessions = useCallback(async () => {
    setDialogOpen(true)
    setSessionsLoading(true)
    try {
      const result = await getActiveSessions(50)
      setActiveSessions(result.sessions)
    } catch (err) {
      console.error('Failed to load active sessions:', err)
    } finally {
      setSessionsLoading(false)
    }
  }, [])

  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const [sessions, agents, callsData, channels] = await Promise.all([
        getSessionStats(),
        getAgentStats(),
        getAgentCalls(undefined, 20),
        getChannelStats(),
      ])
      setData({ sessions, agents, calls: callsData.calls, channels })
      setLastUpdate(new Date())
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 10000) // Auto-refresh every 10s
    return () => clearInterval(interval)
  }, [fetchData])

  const formatNumber = (n: number) => {
    if (n === undefined || n === null) return '-'
    return n.toLocaleString()
  }

  const formatMs = (ms: number) => {
    if (ms === undefined || ms === null) return '-'
    return `${Math.round(ms)}ms`
  }

  return (
    <div className="min-h-[100dvh] bg-[#050508] text-[#F0F2FF] font-[Inter,sans-serif] relative overflow-x-hidden">
      <PageBackground variant="monitor" />
      <Navbar />

      <div className="relative z-10 max-w-[1280px] mx-auto px-6 pt-20 pb-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: easeDefault }}
          className="flex items-center justify-between mb-8"
        >
          <div className="flex items-center gap-3">
            <Activity size={24} className="text-[#38F8FF]" />
            <div>
              <h1 className="text-xl font-semibold" style={{ color: '#F0F2FF', fontFamily: 'Inter, sans-serif' }}>
                监控面板
              </h1>
              <p className="text-xs text-[#4A5068]">
                实时监控 Agent 调用与会话状态
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-[#4A5068]">
              更新: {formatDateTimeSeconds(lastUpdate)}
            </span>
            <button
              onClick={fetchData}
              className="p-2 rounded-lg bg-[rgba(56,248,255,0.08)] border border-[rgba(56,248,255,0.15)] hover:bg-[rgba(56,248,255,0.15)] transition-colors"
            >
              <RefreshCw size={16} className="text-[#38F8FF]" />
            </button>
          </div>
        </motion.div>

        {/* Error State */}
        {error && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="bg-[rgba(10,10,18,0.7)] backdrop-blur-[24px] border border-[rgba(56,248,255,0.08)] border-l-4 border-l-[#FF4757] rounded-2xl p-4 mb-6"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={18} className="text-[#FF4757]" />
              <span className="text-sm text-[#FF4757]">{error}</span>
            </div>
          </motion.div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard
            icon={Users}
            label="活跃会话"
            value={formatNumber(data.sessions?.active ?? 0)}
            color="#38F8FF"
            delay={0}
            onClick={handleOpenActiveSessions}
          />
          <StatCard
            icon={Phone}
            label="今日会话"
            value={formatNumber(data.sessions?.totalToday ?? 0)}
            color="#7B61FF"
            delay={0.1}
          />
          <StatCard
            icon={Clock}
            label="平均响应"
            value={formatMs(data.sessions?.avgResponseTime ?? 0)}
            color="#00E5A0"
            delay={0.2}
          />
          <StatCard
            icon={TrendingUp}
            label="成功率"
            value={data.agents ? `${Math.round(data.agents.successRate * 100)}%` : '-'}
            color="#FFB020"
            delay={0.3}
          />
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          <PlatformBarChart agents={data.agents} />
          <ChannelDistribution channels={data.channels} />
        </div>

        {/* Calls Table */}
        <CallsTable calls={data.calls} />

        {/* Loading Overlay */}
        {loading && !data.sessions && (
          <div className="fixed inset-0 bg-[#050508]/50 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="flex items-center gap-3">
              <Wifi size={20} className="text-[#38F8FF] animate-pulse" />
              <span className="text-sm text-[#38F8FF]">
                加载监控数据...
              </span>
            </div>
          </div>
        )}

        {/* Active Sessions Dialog */}
        <AnimatePresence>
          {dialogOpen && (
            <ActiveSessionsDialog
              sessions={activeSessions}
              loading={sessionsLoading}
              onClose={() => setDialogOpen(false)}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
