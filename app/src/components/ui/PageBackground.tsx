/**
 * PageBackground — 每个页面独立的美学背景层
 *
 * Variants:
 *   home    — "Cosmic Void": 深邃星空感，动态光晕 + 粒子网格
 *   config  — "Command Center": 精密网格线 + 冷调渐变
 *   demo    — "Desk Experience": 柔和径向光 + 微纹理，衬托手机
 *   monitor — "Tactical Display": 暗色扫描线 + 数据氛围
 */

import { memo } from 'react';

type BgVariant = 'home' | 'config' | 'demo' | 'monitor';

interface PageBackgroundProps {
  variant: BgVariant;
}

/* ------------------------------------------------------------------ */
/*  Home: Cosmic Void                                                  */
/* ------------------------------------------------------------------ */
function HomeBackground() {
  return (
    <>
      {/* Deep void base with animated gradient */}
      <div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse at 50% 0%, #0D0D1A 0%, #050508 70%)',
        }}
      />
      {/* Animated light beam */}
      <div
        className="absolute inset-0 animate-gradient-sweep opacity-[0.03]"
        style={{
          background: 'linear-gradient(180deg, transparent 0%, #38F8FF 45%, #7B61FF 55%, transparent 100%)',
          backgroundSize: '100% 200%',
        }}
      />
      {/* Dot grid — denser than other pages for depth */}
      <div
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(56,248,255,0.06) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      {/* Floating orbs of light */}
      <div
        className="absolute w-[600px] h-[600px] rounded-full blur-[120px] opacity-[0.04]"
        style={{ background: '#38F8FF', top: '-200px', left: '50%', transform: 'translateX(-50%)' }}
      />
      <div
        className="absolute w-[400px] h-[400px] rounded-full blur-[100px] opacity-[0.03]"
        style={{ background: '#7B61FF', bottom: '10%', right: '5%' }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Config: Command Center                                             */
/* ------------------------------------------------------------------ */
function ConfigBackground() {
  return (
    <>
      {/* Structured grid — visible, engineering feel */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(rgba(56,248,255,0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(56,248,255,0.03) 1px, transparent 1px)
          `,
          backgroundSize: '60px 60px',
        }}
      />
      {/* Subtle diagonal accent — command center / HUD feel */}
      <div
        className="absolute inset-0 opacity-[0.015]"
        style={{
          background: 'repeating-linear-gradient(-30deg, transparent, transparent 100px, rgba(56,248,255,0.1) 100px, rgba(56,248,255,0.1) 101px)',
        }}
      />
      {/* Cool ambient */}
      <div
        className="absolute top-0 right-0 w-[500px] h-[500px] rounded-full blur-[150px] opacity-[0.03]"
        style={{ background: '#38F8FF' }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Demo: Desk Experience                                              */
/* ------------------------------------------------------------------ */
function DemoBackground() {
  return (
    <>
      {/* Warm dark background — like a desk surface */}
      <div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse at 50% 40%, #111122 0%, #08080E 60%, #050508 100%)',
        }}
      />
      {/* Soft radial glow behind where the phone sits */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[700px] rounded-full blur-[100px] opacity-[0.06]"
        style={{ background: '#38F8FF' }}
      />
      {/* Very subtle noise-like dot pattern */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.02) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Monitor: Tactical Display                                          */
/* ------------------------------------------------------------------ */
function MonitorBackground() {
  return (
    <>
      {/* Dark base with very subtle green tint — terminal feel */}
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(180deg, #060A08 0%, #050508 40%, #050508 100%)',
        }}
      />
      {/* Horizontal scan lines — subtle */}
      <div
        className="absolute inset-0 opacity-[0.015]"
        style={{
          backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,229,160,0.1) 2px, rgba(0,229,160,0.1) 4px)',
        }}
      />
      {/* Data grid */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage: `
            linear-gradient(rgba(0,229,160,0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0,229,160,0.03) 1px, transparent 1px)
          `,
          backgroundSize: '80px 80px',
        }}
      />
      {/* Green accent orb — top right, faint */}
      <div
        className="absolute top-0 right-0 w-[400px] h-[300px] rounded-full blur-[120px] opacity-[0.025]"
        style={{ background: '#00E5A0' }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Export                                                             */
/* ------------------------------------------------------------------ */

const BACKGROUNDS: Record<BgVariant, React.FC> = {
  home: HomeBackground,
  config: ConfigBackground,
  demo: DemoBackground,
  monitor: MonitorBackground,
};

export const PageBackground = memo(function PageBackground({ variant }: PageBackgroundProps) {
  const Bg = BACKGROUNDS[variant];
  return (
    <div className="fixed inset-0 pointer-events-none z-0">
      <Bg />
    </div>
  );
});

export default PageBackground;
