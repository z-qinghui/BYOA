import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Home, Settings, Activity, Menu, X } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'home', label: '首页', icon: Home, href: '/' },
  { id: 'config', label: 'Agent 配置', icon: Settings, href: '/config' },
  { id: 'monitor', label: '监控', icon: Activity, href: '/monitor' },
];

const easeSpring = [0.34, 1.56, 0.64, 1] as [number, number, number, number];
const easeDefault = [0.16, 1, 0.3, 1] as [number, number, number, number];

export default function Navbar() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Track scroll for background opacity
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const currentPath = location.pathname;
  const activeId = NAV_ITEMS.find(
    item => item.href === '/' ? currentPath === '/' : currentPath.startsWith(item.href)
  )?.id || 'home';

  return (
    <>
      {/* ── Navbar ── */}
      <motion.nav
        initial={{ y: -80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: easeDefault }}
        className="fixed top-0 left-0 right-0 z-50 h-14"
        style={{
          background: scrolled
            ? 'rgba(5, 5, 8, 0.92)'
            : 'rgba(5, 5, 8, 0.78)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderBottom: '1px solid rgba(56, 248, 255, 0.08)',
          transition: 'background 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* ── Bottom energy line ── */}
        <div
          className="absolute bottom-0 left-0 right-0 h-px opacity-60"
          style={{
            background: 'linear-gradient(90deg, transparent 0%, #38F8FF 15%, #7B61FF 50%, #38F8FF 85%, transparent 100%)',
            animation: 'navbarGlow 4s ease-in-out infinite alternate',
          }}
        />

        <div className="max-w-[1440px] mx-auto h-full flex items-center justify-between px-4 lg:px-6">
          {/* ── Brand ── */}
          <Link
            to="/"
            className="flex items-center gap-2.5 group shrink-0"
          >
            {/* Terminal cursor mark */}
            <div className="relative flex items-center justify-center w-8 h-8 rounded-lg overflow-hidden"
              style={{ background: 'rgba(56, 248, 255, 0.08)', border: '1px solid rgba(56, 248, 255, 0.15)' }}
            >
              <span
                className="font-mono text-base font-bold relative z-10"
                style={{ color: '#38F8FF' }}
              >
                &gt;
              </span>
              {/* Pulse ring on hover */}
              <div
                className="absolute inset-0 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                style={{
                  background: 'radial-gradient(circle at center, rgba(56,248,255,0.15) 0%, transparent 70%)',
                }}
              />
            </div>
            <div className="flex flex-col leading-none">
              <span
                className="font-mono text-sm font-medium tracking-tight"
                style={{ color: '#F0F2FF' }}
              >
                AICC
              </span>
              <span
                className="font-mono text-[9px] tracking-[0.1em] uppercase"
                style={{ color: '#4A5068' }}
              >
                BYOA
              </span>
            </div>
          </Link>

          {/* ── Desktop Nav Links ── */}
          <div className="hidden md:flex items-center gap-1 relative">
            {NAV_ITEMS.map(item => {
              const Icon = item.icon;
              const isActive = item.id === activeId;
              return (
                <Link
                  key={item.id}
                  to={item.href}
                  className="relative px-4 py-2 rounded-lg flex items-center gap-2 transition-colors duration-200 group"
                  style={{ color: isActive ? '#F0F2FF' : '#8892A8' }}
                  onMouseEnter={e => {
                    if (!isActive) (e.currentTarget as HTMLElement).style.color = '#F0F2FF';
                  }}
                  onMouseLeave={e => {
                    if (!isActive) (e.currentTarget as HTMLElement).style.color = '#8892A8';
                  }}
                >
                  {/* Hover background */}
                  <div
                    className="absolute inset-0 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                    style={{ background: 'rgba(56, 248, 255, 0.04)' }}
                  />

                  <Icon
                    size={15}
                    className="relative z-10 transition-colors duration-200"
                    style={{ color: isActive ? '#38F8FF' : 'inherit' }}
                  />
                  <span
                    className="relative z-10 font-mono text-[13px] tracking-[0.02em] transition-colors duration-200"
                  >
                    {item.label}
                  </span>

                  {/* Active indicator bar */}
                  {isActive && (
                    <motion.div
                      layoutId="navbar-active-indicator"
                      className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full"
                      style={{
                        background: '#38F8FF',
                        boxShadow: '0 0 8px rgba(56, 248, 255, 0.5), 0 0 16px rgba(56, 248, 255, 0.2)',
                      }}
                      transition={{ duration: 0.35, ease: easeSpring }}
                    />
                  )}
                </Link>
              );
            })}
          </div>

          {/* ── Right: Status + Version ── */}
          <div className="hidden md:flex items-center gap-3 shrink-0">
            {/* Status indicator */}
            <div className="flex items-center gap-2">
              <span
                className="inline-block w-2 h-2 rounded-full relative"
                style={{
                  background: '#00E5A0',
                  boxShadow: '0 0 6px #00E5A0, 0 0 12px rgba(0,229,160,0.4)',
                }}
              >
                <span
                  className="absolute inset-[-3px] rounded-full"
                  style={{
                    border: '1px solid rgba(0,229,160,0.3)',
                    animation: 'statusPulse 2s ease-out infinite',
                  }}
                />
              </span>
              <span className="font-mono text-[10px] tracking-[0.08em] uppercase" style={{ color: '#4A5068' }}>
                系统在线
              </span>
            </div>
            {/* Version */}
            <span
              className="font-mono text-[10px] px-2 py-0.5 rounded"
              style={{
                color: '#4A5068',
                background: 'rgba(56, 248, 255, 0.04)',
                border: '1px solid rgba(56, 248, 255, 0.06)',
              }}
            >
              v2.1
            </span>
          </div>

          {/* ── Mobile Hamburger ── */}
          <button
            onClick={() => setMobileOpen(prev => !prev)}
            className="md:hidden relative z-50 p-2 rounded-lg transition-colors"
            style={{ color: '#8892A8' }}
            aria-label={mobileOpen ? '关闭菜单' : '打开菜单'}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </motion.nav>

      {/* ── Mobile Menu Overlay ── */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-40 md:hidden"
            style={{ background: 'rgba(5, 5, 8, 0.95)', backdropFilter: 'blur(24px)' }}
          >
            <div className="flex flex-col items-center justify-center h-full gap-1 px-6">
              {NAV_ITEMS.map((item, i) => {
                const Icon = item.icon;
                const isActive = item.id === activeId;
                return (
                  <motion.div
                    key={item.id}
                    initial={{ y: 40, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 20, opacity: 0 }}
                    transition={{
                      duration: 0.4,
                      delay: 0.08 * i,
                      ease: easeSpring,
                    }}
                    className="w-full max-w-[280px]"
                  >
                    <Link
                      to={item.href}
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-4 px-5 py-4 rounded-xl w-full transition-all duration-300"
                      style={{
                        color: isActive ? '#F0F2FF' : '#8892A8',
                        background: isActive ? 'rgba(56, 248, 255, 0.06)' : 'transparent',
                        border: isActive
                          ? '1px solid rgba(56, 248, 255, 0.2)'
                          : '1px solid rgba(56, 248, 255, 0.05)',
                      }}
                    >
                      <Icon
                        size={20}
                        style={{ color: isActive ? '#38F8FF' : '#4A5068' }}
                      />
                      <span className="font-mono text-base tracking-[0.04em]">
                        {item.label}
                      </span>
                      {isActive && (
                        <motion.div
                          layoutId="mobile-active-dot"
                          className="ml-auto w-1.5 h-1.5 rounded-full"
                          style={{
                            background: '#38F8FF',
                            boxShadow: '0 0 8px rgba(56, 248, 255, 0.6)',
                          }}
                        />
                      )}
                    </Link>
                  </motion.div>
                );
              })}

              {/* Status footer in mobile menu */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4, duration: 0.4 }}
                className="mt-8 flex items-center gap-2"
              >
                <span
                  className="inline-block w-1.5 h-1.5 rounded-full"
                  style={{
                    background: '#00E5A0',
                    boxShadow: '0 0 6px #00E5A0',
                  }}
                />
                <span className="font-mono text-[11px] tracking-[0.08em]" style={{ color: '#4A5068' }}>
                  系统在线 · v2.1
                </span>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Keyframe injection ── */}
      <style>{`
        @keyframes navbarGlow {
          0% { opacity: 0.4; }
          50% { opacity: 1; }
          100% { opacity: 0.4; }
        }
      `}</style>
    </>
  );
}
