import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { saveConfig, testAgent } from '../services/api';
import { formatDateTime } from '../utils/time';
import { PageBackground } from '../components/ui/PageBackground';
import Navbar from '../components/Navbar';
import {
  Settings,
  Plus,
  Trash2,
  Check,
  Copy,
  QrCode,
  Smartphone,
  ChevronDown,
  Lock,
  X,
  Pencil,
  Eye,
  EyeOff,
  Plug,
} from 'lucide-react';

/* ───────────────────────── types ───────────────────────── */

interface AgentRole {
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
  channels: string[];
}

/** 全局对话历史配置 */
interface HistoryConfig {
  maxMessages: number; // Agent 切换时传递的最大历史消息数，默认 20
}

interface Channel {
  id: string;
  name: string;
  icon: 'text' | 'voice';
  enabled: boolean;
}

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error';
}

/* ─────────────────────── constants ─────────────────────── */

const PLATFORMS = [
  { value: 'fastgpt', label: 'FastGPT', icon: '/icon-fastgpt.svg' },
  { value: 'coze', label: '扣子 Coze', icon: '/icon-coze.svg' },
  { value: 'bailian', label: '阿里百炼', icon: '/icon-bailian.svg' },
  { value: 'dify', label: 'Dify', icon: '/icon-dify.svg' },
  { value: 'custom', label: 'Custom', icon: '' },
];

const DEFAULT_ROLES: AgentRole[] = [];

const DEFAULT_HISTORY_CONFIG: HistoryConfig = {
  maxMessages: 20,
};

const ROLE_COLORS = ['#38F8FF', '#7B61FF', '#00E5A0', '#FFB020'];

/* ── localStorage cache keys ── */
const CACHE_KEY = 'aicc_agent_config_v2';

interface CachedConfig {
  roles: AgentRole[];
  channels: Channel[];
  historyConfig: HistoryConfig;
  updatedAt: number;
}

function loadCachedConfig(): CachedConfig | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.roles || !Array.isArray(parsed.roles)) return null;
    return parsed as CachedConfig;
  } catch {
    return null;
  }
}

function saveCachedConfig(roles: AgentRole[], historyConfig: HistoryConfig) {
  try {
    const data: CachedConfig = { roles, channels: [], historyConfig, updatedAt: Date.now() };
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch { /* quota exceeded or private browsing — silently ignore */ }
}

function clearCachedConfig() {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch { /* ignore */ }
}

/* ── platform-specific field configs ──
 * 基于 agent平台请求示例.md 精简：每个平台只暴露必要字段
 */
const PLATFORM_FIELDS: Record<string, {
  showAgentId: boolean;
  agentIdLabel: string;
  agentIdPlaceholder: string;
  apiKeyLabel: string;
  apiKeyPlaceholder: string;
  showBaseUrl: boolean;
  baseUrlLabel?: string;
  baseUrlPlaceholder?: string;
  /** 预设接口地址，切换平台时自动填入（自定义平台无默认值） */
  defaultBaseUrl?: string;
  /** 该平台的说明提示 */
  hint?: string;
  /** agentId 是否在测试连接时必填，默认 true */
  requireAgentIdForTest?: boolean;
}> = {
  fastgpt: {
    showAgentId: true,
    agentIdLabel: 'Chat ID',
    agentIdPlaceholder: 'my_chatId（可选，用于延续对话）',
    apiKeyLabel: 'API Key',
    apiKeyPlaceholder: 'fastgpt-xxxxxxxxxxxxxxxx',
    showBaseUrl: true,
    baseUrlLabel: 'FastGPT 地址',
    baseUrlPlaceholder: 'https://cloud.fastgpt.cn/api',
    hint: '仅需 API Key 即可调用；Chat ID 用于多轮对话延续',
    requireAgentIdForTest: false,
    defaultBaseUrl: 'https://cloud.fastgpt.cn/api',
  },
  coze: {
    showAgentId: true,
    agentIdLabel: 'Bot ID',
    agentIdPlaceholder: '请输入Coze Bot ID',
    apiKeyLabel: 'Access Token',
    apiKeyPlaceholder: 'pat_xxxxxxxxxxxxxxxx',
    showBaseUrl: true,
    hint: '需要 Bot ID + Access Token 进行调用',
    baseUrlLabel: 'Coze 地址',
    baseUrlPlaceholder: 'https://api.coze.cn',
    defaultBaseUrl: 'https://api.coze.cn',
  },
  dify: {
    showAgentId: false,
    agentIdLabel: '',
    agentIdPlaceholder: '',
    apiKeyLabel: 'API Key',
    apiKeyPlaceholder: 'app-xxxxxxxxxxxxxxxx',
    showBaseUrl: true,
    baseUrlLabel: 'Dify 地址',
    baseUrlPlaceholder: 'https://api.dify.ai',
    hint: 'API Key 即标识应用，无需额外的应用 ID',
    defaultBaseUrl: 'https://api.dify.ai',
  },
  bailian: {
    showAgentId: true,
    agentIdLabel: '应用ID (APP_ID)',
    agentIdPlaceholder: '请输入百炼应用ID',
    apiKeyLabel: 'API Key',
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    showBaseUrl: true,
    hint: 'APP_ID 在请求 URL 路径中，必填',
    baseUrlLabel: '百炼地址',
    baseUrlPlaceholder: 'https://dashscope.aliyuncs.com',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com',
  },
  custom: {
    showAgentId: true,
    agentIdLabel: 'Model Name',
    agentIdPlaceholder: 'mimo-v2.5 / gpt-4o-mini / deepseek-chat',
    apiKeyLabel: 'API Key',
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    showBaseUrl: true,
    baseUrlLabel: 'API 地址',
    baseUrlPlaceholder: 'https://api.openai.com/v1',
    hint: '兼容 OpenAI /v1/chat/completions 格式，Model Name 为必填',
  },
};

/* ─────────────────────── easing ─────────────────────── */

const easeDefault = [0.16, 1, 0.3, 1] as [number, number, number, number];
const easeSpring = [0.34, 1.56, 0.64, 1] as [number, number, number, number];

/* ─────────────────────── component ─────────────────────── */

export default function Config() {
  /* ── per-role UI state ── */
  const [roleKeyVisible, setRoleKeyVisible] = useState<Record<string, boolean>>({});
  const [roleTestStatus, setRoleTestStatus] = useState<Record<string, 'idle' | 'testing' | 'success' | 'failed'>>({});
  const [roleSaved, setRoleSaved] = useState<Record<string, boolean>>({});

  /* ── restore from localStorage cache ── */
  const cached = useRef(loadCachedConfig());
  const [cacheRestored, setCacheRestored] = useState(!!cached.current);

  /* ── column 1: agent configuration ── */
  const [roles, setRoles] = useState<AgentRole[]>(
    cached.current?.roles?.length ? cached.current.roles : DEFAULT_ROLES
  );
  const [historyConfig, setHistoryConfig] = useState<HistoryConfig>(
    cached.current?.historyConfig || DEFAULT_HISTORY_CONFIG
  );
  /* ── column 2: channels & QR ── */
  const [qrGenerated, setQrGenerated] = useState(false);
  const [qrScanning, setQrScanning] = useState(false);
  const [qrData, setQrData] = useState('');
  const [sessionId, setSessionId] = useState('a1b2c3d4-e5f6-7890');
  const [copyFeedback, setCopyFeedback] = useState(false);

  /* ── toast ── */
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = useRef(0);

  const addToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = `toast-${++toastIdRef.current}`;
    setToasts(prev => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  }, []);

  /* ── countdown ── */
  const [countdown, setCountdown] = useState(86400);
  useEffect(() => {
    if (!qrGenerated) return;
    const timer = setInterval(() => {
      setCountdown(c => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [qrGenerated]);

  const formatCountdown = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  /* ── handlers ── */
  const addRole = () => {
    if (roles.length >= 8) {
      addToast('最多支持8个Agent角色', 'error');
      return;
    }
    const newRole: AgentRole = {
      id: `r-${Date.now()}`,
      name: `Agent ${roles.length + 1}`,
      platform: 'fastgpt',
      agentId: '',
      apiKey: '',
      description: '',
      borderColor: ROLE_COLORS[roles.length % ROLE_COLORS.length],
      channels: [],
    };
    setRoles(prev => [...prev, newRole]);
    // Auto-scroll to new role after render
    window.setTimeout(() => {
      const cards = document.querySelectorAll('[data-role-card]');
      const lastCard = cards[cards.length - 1] as HTMLElement;
      lastCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  const removeRole = (id: string) => {
    setRoles(prev => prev.filter(r => r.id !== id));
  };

  const updateRole = (id: string, updates: Partial<AgentRole>) => {
    setRoles(prev => prev.map(r => (r.id === id ? { ...r, ...updates } : r)));
  };

  const generateQR = async () => {
    // Validate: at least one agent for text and one for voice
    const textAgents = roles.filter(r => (r.channels || []).includes('text'));
    const voiceAgents = roles.filter(r => (r.channels || []).includes('voice'));
    if (textAgents.length === 0 || voiceAgents.length === 0) {
      addToast('文本和语音至少各配置一个智能体，请先配置。', 'error');
      return;
    }

    try {
      // Collect channels from per-agent config (union of all agent channels)
      const allChannels = [...new Set(roles.flatMap(r => r.channels || []))];
      const res = await saveConfig(roles, allChannels.length > 0 ? allChannels : ['text'], historyConfig);
      const url = res.qr_url.replace(/^http:\/\/localhost:\d+/, window.location.origin);
      setQrData(url);
      setQrGenerated(true);
      setQrScanning(true);
      setSessionId(res.session_id);
      window.setTimeout(() => setQrScanning(false), 800);
    } catch {
      // Fallback: generate client-side QR (works without backend)
      const allChannels = [...new Set(roles.flatMap(r => r.channels || []))];
      const payload = JSON.stringify({
        v: 1,
        agents: roles.map(r => ({
          id: r.id,
          name: r.name,
          platform: r.platform,
          channels: r.channels,
        })),
        channels: allChannels.length > 0 ? allChannels : ['text'],
        ts: Date.now(),
      });
      const token = btoa(encodeURIComponent(payload)).replace(/=/g, '');
      const url = `${window.location.origin}${window.location.pathname}#/demo?cfg=${token}`;
      setQrData(url);
      setQrGenerated(true);
      setQrScanning(true);
      window.setTimeout(() => setQrScanning(false), 800);
    }
  };

  // Fallback-safe copy using execCommand + temporary textarea
  const safeCopy = (text: string): boolean => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.setAttribute('readonly', '');
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    document.body.removeChild(ta);
    return ok;
  };

  const handleCopyLink = () => {
    const ok = safeCopy(qrData);
    if (ok) {
      setCopyFeedback(true);
      addToast('已复制链接', 'success');
      window.setTimeout(() => setCopyFeedback(false), 2000);
    } else {
      addToast('复制失败，请手动复制', 'error');
    }
  };

  const handleCopySession = () => {
    const ok = safeCopy(sessionId);
    if (ok) {
      addToast('已复制 Session ID', 'success');
    } else {
      addToast('复制失败，请手动复制', 'error');
    }
  };

  /* ── test connection for a single agent ── */
  const handleTestConnection = async (roleId: string) => {
    const role = roles.find(r => r.id === roleId);
    if (!role) return;
    const fields = PLATFORM_FIELDS[role.platform];
    if (!role.apiKey) {
      addToast('请先填写 API Key', 'error');
      setRoleTestStatus(prev => ({ ...prev, [roleId]: 'failed' }));
      return;
    }
    // agentId is required only if the platform mandates it (defaults to true when showAgentId)
    if (fields?.showAgentId && fields?.requireAgentIdForTest !== false && !role.agentId) {
      addToast(`请先填写 ${fields.agentIdLabel}`, 'error');
      setRoleTestStatus(prev => ({ ...prev, [roleId]: 'failed' }));
      return;
    }
    setRoleTestStatus(prev => ({ ...prev, [roleId]: 'testing' }));
    try {
      const data = await testAgent(role.platform, role.agentId, role.apiKey, role.baseUrl);
      if (data.success) {
        setRoleTestStatus(prev => ({ ...prev, [roleId]: 'success' }));
        addToast(`【${role.name}】连接测试通过`, 'success');
      } else {
        throw new Error(data.error || '测试失败');
      }
    } catch (err: any) {
      setRoleTestStatus(prev => ({ ...prev, [roleId]: 'failed' }));
      addToast(`【${role.name}】连接测试失败: ${err.message}`, 'error');
    }
  };

  /* ── save a single agent config ── */
  const handleSaveRole = (roleId: string) => {
    const role = roles.find(r => r.id === roleId);
    if (!role) return;
    setRoleSaved(prev => ({ ...prev, [roleId]: true }));
    addToast(`【${role.name}】配置已保存`, 'success');
    // In real implementation: persist to backend
  };

  /* ── auto-save to localStorage on config changes ── */
  useEffect(() => {
    if (!cacheRestored) return; // Don't save during initial restore
    const timer = window.setTimeout(() => {
      saveCachedConfig(roles, historyConfig);
    }, 500); // Debounce 500ms
    return () => window.clearTimeout(timer);
  }, [roles, historyConfig, cacheRestored]);

  /* ── mark cache as restored after mount (allow auto-save) ── */
  useEffect(() => {
    // Small delay to let initial render settle before enabling auto-save
    const timer = window.setTimeout(() => setCacheRestored(true), 200);
    return () => window.clearTimeout(timer);
  }, []);

  /* ── clear browser cache ── */
  const handleClearCache = () => {
    clearCachedConfig();
    addToast('浏览器缓存已清除', 'success');
  };

  /* ── keyboard shortcuts ── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        generateQR();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sessionId, roles, qrData]);

  /* ── styles ── */
  const glassCard =
    'bg-[rgba(10,10,18,0.7)] backdrop-blur-[24px] border border-[rgba(56,248,255,0.08)] rounded-2xl shadow-[0_0_40px_rgba(56,248,255,0.04),inset_0_1px_0_rgba(255,255,255,0.02)] transition-all duration-[400ms]';
  const glassCardHover = 'hover:border-[rgba(56,248,255,0.25)] hover:shadow-[0_0_60px_rgba(56,248,255,0.08),inset_0_1px_0_rgba(255,255,255,0.04)] hover:-translate-y-1';
  const inputField =
    'w-full bg-[rgba(10,10,18,0.8)] border border-[rgba(56,248,255,0.1)] rounded-lg px-4 py-3 text-[#F0F2FF] font-[JetBrains_Mono,monospace] text-sm transition-all duration-300 outline-none focus:border-[rgba(56,248,255,0.4)] focus:shadow-[0_0_0_3px_rgba(56,248,255,0.1)] placeholder:text-[#4A5068]';
  const selectField =
    'w-full bg-[rgba(10,10,18,0.8)] border border-[rgba(56,248,255,0.1)] rounded-lg px-4 py-3 text-[#F0F2FF] font-[Inter,sans-serif] text-sm cursor-pointer outline-none focus:border-[rgba(56,248,255,0.4)] appearance-none';
  const btnPrimary =
    'relative overflow-hidden bg-gradient-to-br from-[#38F8FF] to-[#7B61FF] text-[#050508] rounded-lg px-7 py-3 font-[Space_Grotesk,sans-serif] font-semibold text-[15px] uppercase tracking-[0.04em] cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_8px_32px_rgba(56,248,255,0.3)]';
  const btnSecondary =
    'bg-transparent text-[#38F8FF] border border-[rgba(56,248,255,0.3)] rounded-lg px-7 py-3 font-[Space_Grotesk,sans-serif] font-semibold text-[15px] uppercase tracking-[0.04em] cursor-pointer transition-all duration-300 hover:bg-[rgba(56,248,255,0.1)] hover:border-[rgba(56,248,255,0.6)] hover:shadow-[0_0_20px_rgba(56,248,255,0.15)]';

  return (
    <div className="min-h-[100dvh] bg-[#050508] text-[#F0F2FF] font-[Inter,sans-serif] relative overflow-x-hidden">
      <PageBackground variant="config" />
      <Navbar />

      {/* toasts */}
      <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2">
        <AnimatePresence>
          {toasts.map(t => (
            <motion.div
              key={t.id}
              initial={{ y: -60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -60, opacity: 0 }}
              transition={{ duration: 0.4, ease: easeSpring }}
              className={`${glassCard} px-5 py-3 flex items-center gap-3 min-w-[240px]`}
              style={{ borderLeft: `3px solid ${t.type === 'success' ? '#00E5A0' : '#FF4757'}` }}
            >
              {t.type === 'success' ? (
                <Check size={16} className="text-[#00E5A0]" />
              ) : (
                <X size={16} className="text-[#FF4757]" />
              )}
              <span className="text-sm text-[#F0F2FF]">{t.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* ─── main layout ─── */}
      <div className="relative z-10 flex min-h-[100dvh]" style={{ paddingTop: '80px' }}>
        {/* main content */}
        <main className="flex-1 p-4 lg:p-6">
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.8, ease: easeDefault, delay: 0.4 }}
            className="max-w-[1440px] mx-auto"
          >
            {/* three columns */}
            <div className="flex flex-col xl:flex-row gap-4 lg:gap-6">
              {/* ═════ Column 1: Agent Configuration ═════ */}
              <section className={`${glassCard} ${glassCardHover} p-5 lg:p-6 flex-[60] min-h-[500px] overflow-visible`}>
                <div className="flex items-center gap-3 mb-1">
                  <Settings size={20} className="text-[#38F8FF]" />
                  <h2 className="font-[Inter,sans-serif] font-semibold text-lg text-[#F0F2FF]">
                    Agent 配置
                  </h2>
                  {cached.current && (
                    <span
                      className="px-2 py-0.5 rounded text-[10px] font-[JetBrains_Mono,monospace] bg-[rgba(0,229,160,0.12)] text-[#00E5A0] border border-[rgba(0,229,160,0.25)]"
                      title={`缓存时间: ${formatDateTime(cached.current.updatedAt)}`}
                    >
                      已缓存
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-[#8892A8] mb-5 flex items-center gap-3">
                  每个Agent独立配置平台与API Key
                  <button
                    onClick={handleClearCache}
                    className="text-[11px] text-[#4A5068] hover:text-[#FF4757] transition-colors cursor-pointer ml-auto"
                  >
                    清除缓存
                  </button>
                </p>

                {/* role cards */}
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1 custom-scrollbar">
                  <AnimatePresence mode="popLayout">
                    {roles.map((role, idx) => (
                      <motion.div
                        key={role.id}
                        layout
                        initial={{ x: -20, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        exit={{ scale: 0.95, opacity: 0, maxHeight: 0, marginBottom: 0 }}
                        transition={{
                          duration: 0.4,
                          ease: easeDefault,
                          delay: idx < 3 ? idx * 0.12 : 0,
                        }}
                        className={`${glassCard} p-4 relative`}
                        data-role-card={role.id}
                        style={{ borderLeft: `3px solid ${role.borderColor}` }}
                      >
                        <button
                          onClick={() => removeRole(role.id)}
                          className="absolute top-3 right-3 text-[#4A5068] hover:text-[#FF4757] transition-colors cursor-pointer"
                        >
                          <Trash2 size={16} />
                        </button>
                        {/* role header */}
                        <div className="flex items-center gap-2 mb-3 pr-6 flex-wrap">
                          <div className="flex items-center gap-1.5 group">
                            <input
                              type="text"
                              className="font-[Inter,sans-serif] font-semibold text-[15px] text-[#F0F2FF] bg-transparent border-b border-transparent outline-none focus:border-[#38F8FF] pb-0.5 min-w-[80px] transition-colors"
                              value={role.name}
                              onChange={e => updateRole(role.id, { name: e.target.value })}
                            />
                            <Pencil
                              size={12}
                              className="text-[#4A5068] group-hover:text-[#38F8FF] transition-colors opacity-0 group-hover:opacity-100"
                            />
                          </div>
                          <span
                            className="px-1.5 py-0.5 rounded text-[11px] font-[JetBrains_Mono,monospace]"
                            style={{
                              background: `${role.borderColor}20`,
                              color: role.borderColor,
                              border: `1px solid ${role.borderColor}40`,
                            }}
                          >
                            {PLATFORMS.find(p => p.value === role.platform)?.label?.split(' ')[0] || '未配置'}
                          </span>
                          <span
                            className="px-1.5 py-0.5 rounded text-[11px] font-[JetBrains_Mono,monospace]"
                            style={{
                              background: 'rgba(0,229,160,0.15)',
                              color: '#00E5A0',
                            }}
                          >
                            已启用
                          </span>
                        </div>
                        {/* platform selector */}
                        <div className="mb-3">
                          <label className="block text-[12px] text-[#8892A8] mb-1">平台</label>
                          <div className="relative">
                            <select
                              className={`${selectField} py-2.5 text-sm pr-8`}
                              value={role.platform}
                              onChange={e => updateRole(role.id, { platform: e.target.value, agentId: '', baseUrl: PLATFORM_FIELDS[e.target.value]?.defaultBaseUrl || '' })}
                            >
                              {PLATFORMS.map(p => (
                                <option key={p.value} value={p.value}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              size={12}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#38F8FF] pointer-events-none"
                            />
                          </div>
                        </div>

                        {/* api key — required for all platforms */}
                        <div className="mb-3">
                          <label className="flex items-center gap-1 text-[12px] text-[#8892A8] mb-1">
                            <Lock size={12} />
                            {PLATFORM_FIELDS[role.platform]?.apiKeyLabel || 'API Key'}
                          </label>
                          <div className="relative">
                            <input
                              type={roleKeyVisible[role.id] ? 'text' : 'password'}
                              className={`${inputField} py-2.5 text-sm pr-10`}
                              value={role.apiKey}
                              placeholder={PLATFORM_FIELDS[role.platform]?.apiKeyPlaceholder || 'sk-xxxxxxxxxxxxxxxx'}
                              onChange={e => updateRole(role.id, { apiKey: e.target.value })}
                            />
                            <button
                              onClick={() => setRoleKeyVisible(prev => ({ ...prev, [role.id]: !prev[role.id] }))}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#4A5068] hover:text-[#38F8FF] transition-colors cursor-pointer"
                              tabIndex={-1}
                            >
                              {roleKeyVisible[role.id] ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                        </div>

                        {/* agent id — only for platforms that need it */}
                        {PLATFORM_FIELDS[role.platform]?.showAgentId && (
                          <div className="mb-3">
                            <label className="block text-[12px] text-[#8892A8] mb-1">
                              {PLATFORM_FIELDS[role.platform].agentIdLabel}
                            </label>
                            <input
                              type="text"
                              className={`${inputField} py-2.5 text-sm`}
                              value={role.agentId}
                              placeholder={PLATFORM_FIELDS[role.platform].agentIdPlaceholder}
                              onChange={e => updateRole(role.id, { agentId: e.target.value })}
                            />
                          </div>
                        )}

                        {/* base url — only for platforms that need it */}
                        {PLATFORM_FIELDS[role.platform]?.showBaseUrl && (
                          <div className="mb-3">
                            <label className="block text-[12px] text-[#8892A8] mb-1">
                              {PLATFORM_FIELDS[role.platform].baseUrlLabel}
                            </label>
                            <input
                              type="text"
                              className={`${inputField} py-2.5 text-sm`}
                              value={role.baseUrl || ''}
                              placeholder={PLATFORM_FIELDS[role.platform].baseUrlPlaceholder}
                              onChange={e => updateRole(role.id, { baseUrl: e.target.value })}
                            />
                          </div>
                        )}

                        {/* platform hint */}
                        {PLATFORM_FIELDS[role.platform]?.hint && (
                          <p className="mb-3 text-[11px] text-[#4A5068] leading-relaxed">
                            💡 {PLATFORM_FIELDS[role.platform].hint}
                          </p>
                        )}

                        {/* description */}
                        <div className="mb-3">
                          <label className="block text-[12px] text-[#8892A8] mb-1">描述</label>
                          <textarea
                            className={`${inputField} py-2.5 text-sm min-h-[48px] resize-y`}
                            placeholder="负责..."
                            value={role.description}
                            onChange={e => updateRole(role.id, { description: e.target.value })}
                          />
                        </div>
                        {/* channels — per-agent text/voice assignment */}
                        <div className="mb-3">
                          <label className="block text-[12px] text-[#8892A8] mb-1.5">适用渠道</label>
                          <div className="flex gap-3">
                            {(['text', 'voice'] as const).map(ch => {
                              const checked = (role.channels || []).includes(ch);
                              return (
                                <label
                                  key={ch}
                                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer transition-all text-xs ${
                                    checked
                                      ? 'bg-[rgba(56,248,255,0.08)] border-[rgba(56,248,255,0.3)] text-[#38F8FF]'
                                      : 'border-[rgba(56,248,255,0.1)] text-[#4A5068] hover:border-[rgba(56,248,255,0.2)]'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      const cur = role.channels || [];
                                      const next = checked ? cur.filter(c => c !== ch) : [...cur, ch];
                                      updateRole(role.id, { channels: next });
                                    }}
                                    className="sr-only"
                                  />
                                  <span className={`w-3 h-3 rounded border flex items-center justify-center ${
                                    checked ? 'bg-[#38F8FF] border-[#38F8FF]' : 'border-[rgba(56,248,255,0.3)]'
                                  }`}>
                                    {checked && <Check size={8} className="text-[#050508]" />}
                                  </span>
                                  {ch === 'text' ? '文本' : '语音'}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                        {/* system prompt — only for Custom platform */}
                        {role.platform === 'custom' && (
                        <div>
                          <label className="block text-[12px] text-[#8892A8] mb-1">
                            System Prompt
                            <span className="text-[10px] text-[#4A5068] ml-1">（可选，覆盖默认提示词）</span>
                          </label>
                          <textarea
                            className={`${inputField} py-2.5 text-sm min-h-[80px] resize-y font-mono text-[12px]`}
                            placeholder="你是一个专业的客服助手..."
                            value={role.systemPrompt || ''}
                            onChange={e => updateRole(role.id, { systemPrompt: e.target.value })}
                          />
                        </div>
                        )}
                        {/* action buttons: test connection + save */}
                        <div className="mt-3 pt-3 border-t border-[rgba(56,248,255,0.06)] flex items-center gap-3">
                          <button
                            onClick={() => handleTestConnection(role.id)}
                            disabled={roleTestStatus[role.id] === 'testing'}
                            className={`flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg transition-all cursor-pointer border ${
                              roleTestStatus[role.id] === 'success'
                                ? 'border-[#00E5A0] text-[#00E5A0] bg-[rgba(0,229,160,0.08)]'
                                : roleTestStatus[role.id] === 'testing'
                                  ? 'border-[#FFB020] text-[#FFB020] bg-[rgba(255,176,32,0.08)] opacity-60'
                                  : 'border-[rgba(56,248,255,0.2)] text-[#38F8FF] bg-[rgba(56,248,255,0.05)] hover:bg-[rgba(56,248,255,0.1)]'
                            }`}
                          >
                            <Plug size={14} />
                            {roleTestStatus[role.id] === 'testing' ? '测试中...'
                              : roleTestStatus[role.id] === 'success' ? '已连通'
                                : roleTestStatus[role.id] === 'failed' ? '重试'
                                  : '连接测试'}
                          </button>
                          <button
                            onClick={() => handleSaveRole(role.id)}
                            disabled={roleTestStatus[role.id] !== 'success' || roleSaved[role.id]}
                            className={`flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg transition-all cursor-pointer ${
                              roleTestStatus[role.id] === 'success' && !roleSaved[role.id]
                                ? 'bg-gradient-to-r from-[#38F8FF] to-[#7B61FF] text-[#050508] font-semibold hover:shadow-[0_0_15px_rgba(56,248,255,0.3)]'
                                : roleSaved[role.id]
                                  ? 'bg-[rgba(0,229,160,0.15)] text-[#00E5A0] font-medium'
                                  : 'bg-[#0F1119] text-[#4A5068] opacity-50 cursor-not-allowed'
                            }`}
                          >
                            {roleSaved[role.id] ? <Check size={14} /> : null}
                            {roleSaved[role.id] ? '已保存' : '保存'}
                          </button>
                          {roleTestStatus[role.id] === 'failed' && (
                            <span className="text-[11px] text-[#FF4757]">连接失败，请检查配置</span>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>

                {/* add role button */}
                <button
                  onClick={addRole}
                  className={`${btnSecondary} w-full mt-3 py-2.5 text-sm flex items-center justify-center gap-2`}
                >
                  <Plus size={16} />
                  添加Agent角色
                </button>

                {/* Agent协同策略 — hidden */}
              </section>

              {/* ═════ Column 2: Routing & QR ═════ */}
              <section className={`${glassCard} ${glassCardHover} p-5 lg:p-6 flex-[25]`}>
                <div className="flex items-center gap-3 mb-1">
                  <Smartphone size={20} className="text-[#38F8FF]" />
                  <h2 className="font-[Inter,sans-serif] font-semibold text-lg text-[#F0F2FF]">
                    调度与体验
                  </h2>
                </div>
                <p className="text-[13px] text-[#8892A8] mb-5">
                  每 Agent 独立配置渠道，关键词触发切换
                </p>

                {/* Agent routing summary */}
                <div className="space-y-2 mb-4">
                  {roles.map(role => {
                    const agentChannels = role.channels || [];
                    return (
                      <div key={role.id} className="flex items-center gap-2 text-xs">
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ background: role.borderColor }}
                        />
                        <span className="text-[#F0F2FF] truncate flex-1">{role.name}</span>
                        <span className="text-[#4A5068]">
                          {agentChannels.length === 0 ? '未分配'
                            : agentChannels.map(c => c === 'text' ? '文本' : '语音').join('+')}
                        </span>
                      </div>
                    );
                  })}
                  {roles.length === 0 && (
                    <p className="text-xs text-[#4A5068]">请先在左侧添加 Agent</p>
                  )}
                </div>

                {/* Agent 调度配置 */}
                <div className="pt-4 border-t border-[rgba(56,248,255,0.06)]">
                  <h3 className="font-[Inter,sans-serif] font-semibold text-sm text-[#F0F2FF] mb-1">
                    上下文策略
                  </h3>
                  <p className="text-[12px] text-[#8892A8] mb-4">
                    切换 Agent 时携带的历史消息数
                  </p>
                  <div className="mb-3">
                    <label className="flex items-center justify-between text-[12px] text-[#8892A8] mb-1">
                      <span>最大历史消息数</span>
                      <span className="font-[JetBrains_Mono,monospace] text-[#38F8FF]">{historyConfig.maxMessages}</span>
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={5}
                      value={historyConfig.maxMessages}
                      onChange={e => setHistoryConfig(prev => ({ ...prev, maxMessages: Number(e.target.value) }))}
                      className="w-full accent-[#38F8FF]"
                    />
                    <div className="flex justify-between mt-0.5">
                      <span className="text-[10px] text-[#4A5068]">0（无历史）</span>
                      <span className="text-[10px] text-[#4A5068]">50</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#4A5068] leading-relaxed">
                    切换 Agent 时携带最近 N 条对话历史，让新 Agent 理解上下文。设为 0 则每次切换都是全新对话。
                  </p>
                </div>

                {/* QR generation section */}
                <div className="mt-8 pt-6 border-t border-[rgba(56,248,255,0.06)]">
                  <h3 className="font-[Inter,sans-serif] font-semibold text-base text-[#F0F2FF] mb-1">
                    生成体验二维码
                  </h3>
                  <p className="text-xs text-[#8892A8] mb-4">
                    扫码即可在手机上体验配置效果
                  </p>

                  <button
                    onClick={generateQR}
                    className={`${btnPrimary} w-full flex items-center justify-center gap-2`}
                  >
                    <QrCode size={16} />
                    <span className="relative z-10">生成二维码</span>
                  </button>

                  {/* QR display area */}
                  <div className="mt-5 flex flex-col items-center">
                    <div
                      className="w-[200px] h-[200px] rounded-xl border border-[rgba(56,248,255,0.1)] bg-[rgba(10,10,18,0.9)] flex items-center justify-center relative overflow-hidden"
                    >
                      <AnimatePresence>
                        {qrGenerated ? (
                          <motion.div
                            key="qr"
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{
                              duration: 0.6,
                              ease: easeSpring,
                            }}
                            className="relative"
                          >
                            <QRCodeSVG
                              value={qrData}
                              size={180}
                              level="M"
                              bgColor="transparent"
                              fgColor="#38F8FF"
                            />
                            {/* scan line */}
                            <AnimatePresence>
                              {qrScanning && (
                                <motion.div
                                  initial={{ top: 0, opacity: 0.8 }}
                                  animate={{ top: 180, opacity: 0 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.8, ease: 'linear' }}
                                  className="absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#38F8FF] to-transparent"
                                />
                              )}
                            </AnimatePresence>
                          </motion.div>
                        ) : (
                          <motion.div
                            key="placeholder"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="flex flex-col items-center gap-2 text-[#4A5068]"
                          >
                            <QrCode size={32} />
                            <span className="font-[JetBrains_Mono,monospace] text-xs text-center">
                              二维码将在此处显示
                            </span>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* session info */}
                    <AnimatePresence>
                      {qrGenerated && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.3, duration: 0.5, ease: easeDefault }}
                          className="mt-4 w-full"
                        >
                          <div className="flex items-center justify-center gap-2 mb-1">
                            <span className="font-[JetBrains_Mono,monospace] text-[11px] text-[#4A5068]">
                              Session: {sessionId.slice(0, 8)}...
                            </span>
                            <button
                              onClick={handleCopySession}
                              className="text-[#4A5068] hover:text-[#38F8FF] transition-colors cursor-pointer"
                            >
                              <Copy size={12} />
                            </button>
                          </div>
                          <p className="text-center font-[JetBrains_Mono,monospace] text-[11px] text-[#4A5068] mb-1">
                            有效期: {formatCountdown(countdown)}
                          </p>
                          <button
                            onClick={handleCopyLink}
                            className={`${btnSecondary} w-full py-2 text-xs flex items-center justify-center gap-1.5 mt-2`}
                          >
                            {copyFeedback ? (
                              <>
                                <Check size={12} />
                                已复制
                              </>
                            ) : (
                              <>
                                <Copy size={12} />
                                复制链接
                              </>
                            )}
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </section>
            </div>

            {/* ═════ Bottom QR Output Area — hidden (duplicate of sidebar QR) ═════ */}
          </motion.div>
        </main>
      </div>

      {/* status pulse animation keyframes */}
      <style>{`
        @keyframes statusPulse {
          0% { transform: scale(1); opacity: 1; }
          100% { transform: scale(2); opacity: 0; }
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(56, 248, 255, 0.15);
          border-radius: 2px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(56, 248, 255, 0.3);
        }
      `}</style>
    </div>
  );
}
