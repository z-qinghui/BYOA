import { useState } from 'react'

const layers = [
  {
    title: '体验感知层',
    sublabel: '文本 · 语音 · 视频',
    color: '#38F8FF',
    items: [
      { label: 'H5 Text', sub: '纯文本/富文本卡片' },
      { label: 'Voice Call', sub: 'ASR/TTS' },
      { label: 'Video Call', sub: 'RTC / 数字人' },
    ],
    desc: '面向客户的统一交互入口，屏蔽底层技术差异，支持文本、语音、视频三种渠道无缝切换。',
  },
  {
    title: 'Agent Native 层',
    sublabel: '多Agent协同 · 意图识别 · 任务分解',
    color: '#7B61FF',
    items: [
      { label: 'Channel Router', sub: '渠道路由器' },
      { label: 'Context Bus', sub: '上下文库' },
      { label: 'Orchestrator', sub: '编排器' },
      { label: 'BYOA Gateway', sub: '网关' },
      { label: 'Merge', sub: '结果合并器' },
    ],
    desc: 'AICC 核心大脑，负责意图识别、任务分解、渠道决策、多Agent并行调度与结果合并。',
  },
  {
    title: '基础架构层',
    sublabel: 'Agora RTC · Easemob IM · Redis · PostgreSQL',
    color: '#FFB020',
    items: [
      { label: 'Agora RTC', sub: 'IM' },
      { label: 'Easemob IM', sub: 'RTC' },
      { label: 'Redis', sub: '缓存/队列' },
      { label: 'PostgreSQL', sub: '数据持久化' },
    ],
    desc: '提供 RTC 音视频传输、IM 即时消息、状态存储等通用底层能力，确保系统稳定可靠。',
  },
]

export default function ArchitectureScene() {
  const [activeLayer, setActiveLayer] = useState<number | null>(null)

  return (
    <div style={{ padding: '20px 0', position: 'relative' }}>
      {/* Data flow arrows between layers */}
      <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', justifyContent: 'space-around', alignItems: 'center' }}>
        {[0, 1].map(i => (
          <svg key={i} width="24" height="40" viewBox="0 0 24 40" style={{ position: 'absolute', top: `${33 + i * 33}%`, transform: 'translateY(-50%)' }}>
            <defs>
              <linearGradient id={`arrowGrad${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={layers[i].color} stopOpacity="0.4" />
                <stop offset="100%" stopColor={layers[i + 1].color} stopOpacity="0.4" />
              </linearGradient>
            </defs>
            <line x1="12" y1="0" x2="12" y2="30" stroke={`url(#arrowGrad${i})`} strokeWidth="1.5" strokeDasharray="4 3">
              <animate attributeName="stroke-dashoffset" from="0" to="-14" dur="1.5s" repeatCount="indefinite" />
            </line>
            <polygon points="6,28 12,38 18,28" fill={layers[i + 1].color} opacity="0.5">
              <animate attributeName="opacity" values="0.3;0.6;0.3" dur="2s" repeatCount="indefinite" />
            </polygon>
          </svg>
        ))}
      </div>

      {/* Three Layer Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, position: 'relative', zIndex: 2 }}>
        {layers.map((layer, idx) => {
          const isActive = activeLayer === idx
          const isDimmed = activeLayer !== null && activeLayer !== idx
          return (
            <div
              key={idx}
              onMouseEnter={() => setActiveLayer(idx)}
              onMouseLeave={() => setActiveLayer(null)}
              style={{
                padding: '28px 32px',
                borderRadius: 16,
                border: `1px solid ${isActive ? layer.color : `${layer.color}20`}`,
                background: isActive
                  ? `linear-gradient(135deg, ${layer.color}08 0%, #0A0A12 60%)`
                  : 'rgba(10,10,18,0.6)',
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
                boxShadow: isActive
                  ? `0 0 40px ${layer.color}15, inset 0 1px 0 ${layer.color}20`
                  : 'inset 0 1px 0 rgba(255,255,255,0.03)',
                transform: isActive ? 'translateY(-4px) scale(1.01)' : 'translateY(0) scale(1)',
                opacity: isDimmed ? 0.4 : 1,
                transition: 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
                cursor: 'default',
              }}
            >
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <div style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: layer.color,
                  boxShadow: `0 0 12px ${layer.color}`,
                }} />
                <h3 style={{
                  fontFamily: "'Space Grotesk', sans-serif",
                  color: isActive ? layer.color : '#F0F2FF',
                  fontSize: 20,
                  fontWeight: 600,
                  letterSpacing: '-0.02em',
                  transition: 'color 0.3s',
                  margin: 0,
                }}>
                  {layer.title}
                </h3>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 11,
                  color: '#4A5068',
                  marginLeft: 'auto',
                }}>
                  Layer {3 - idx}
                </span>
              </div>

              {/* Sublabel */}
              <p style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12,
                color: '#4A5068',
                marginBottom: 16,
                letterSpacing: '0.02em',
              }}>
                {layer.sublabel}
              </p>

              {/* Description */}
              <p style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: 14,
                color: '#8892A8',
                lineHeight: 1.7,
                marginBottom: 20,
              }}>
                {layer.desc}
              </p>

              {/* Component items */}
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
              }}>
                {layer.items.map((item, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 8,
                      background: `${layer.color}10`,
                      border: `1px solid ${layer.color}20`,
                      transition: 'all 0.3s',
                    }}
                  >
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 12,
                      color: layer.color,
                      fontWeight: 500,
                    }}>
                      {item.label}
                    </span>
                    <span style={{
                      fontFamily: "'Inter', sans-serif",
                      fontSize: 11,
                      color: '#4A5068',
                      marginLeft: 6,
                    }}>
                      {item.sub}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {/* BYOA Gateway floating label */}
      <div style={{
        marginTop: 20,
        padding: '16px 24px',
        borderRadius: 12,
        border: '1px solid rgba(255,176,32,0.15)',
        background: 'rgba(10,10,18,0.6)',
        backdropFilter: 'blur(24px)',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
      }}>
        <div style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: '#FFB020',
          boxShadow: '0 0 10px #FFB020',
        }} />
        <span style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 13,
          color: '#FFB020',
          fontWeight: 500,
        }}>
          BYOA Gateway
        </span>
        <span style={{
          fontFamily: "'Inter', sans-serif",
          fontSize: 12,
          color: '#4A5068',
        }}>
          协议转换 · 密钥隔离 · 超时兜底
        </span>
        <div style={{
          display: 'flex',
          gap: 8,
          marginLeft: 'auto',
          flexWrap: 'wrap',
        }}>
          {['Coze', 'Dify', '百炼', 'FastGPT'].map(name => (
            <span key={name} style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11,
              padding: '3px 10px',
              borderRadius: 6,
              background: 'rgba(123,97,255,0.12)',
              color: '#7B61FF',
              border: '1px solid rgba(123,97,255,0.2)',
            }}>
              {name}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
