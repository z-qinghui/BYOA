/**
 * GlassCard — 统一毛玻璃卡片组件
 *
 * Variants:
 *   default  — 标准毛玻璃 (cyan border + subtle glow)
 *   elevated — 悬停即有明显抬起效果 (用于 Config 角色卡片)
 *   subtle   — 低对比度 (用于 Monitor 数据卡片)
 *   flat     — 无边框无模糊 (用于内部嵌套区域)
 *   accent   — 带左侧彩色边框 (用于 Monitor 状态指示)
 */

import { type HTMLAttributes, forwardRef } from 'react';

type CardVariant = 'default' | 'elevated' | 'subtle' | 'flat' | 'accent';

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  accentColor?: string; // only used with variant='accent'
}

const BASE = 'rounded-2xl transition-all duration-[400ms]';

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default:
    'bg-[rgba(10,10,18,0.7)] backdrop-blur-[24px] border border-[rgba(56,248,255,0.08)] shadow-[0_0_40px_rgba(56,248,255,0.04),inset_0_1px_0_rgba(255,255,255,0.02)] hover:border-[rgba(56,248,255,0.2)] hover:shadow-[0_0_50px_rgba(56,248,255,0.06)]',
  elevated:
    'bg-[rgba(10,10,18,0.75)] backdrop-blur-[24px] border border-[rgba(56,248,255,0.08)] shadow-[0_0_40px_rgba(56,248,255,0.04),inset_0_1px_0_rgba(255,255,255,0.02)] hover:border-[rgba(56,248,255,0.25)] hover:shadow-[0_0_60px_rgba(56,248,255,0.08),inset_0_1px_0_rgba(255,255,255,0.04)] hover:-translate-y-1',
  subtle:
    'bg-[rgba(10,10,18,0.5)] backdrop-blur-[12px] border border-[rgba(56,248,255,0.04)] shadow-none',
  flat:
    'bg-[rgba(10,10,18,0.4)] border border-[rgba(56,248,255,0.06)] shadow-none',
  accent:
    'bg-[rgba(10,10,18,0.7)] backdrop-blur-[24px] border border-[rgba(56,248,255,0.08)] shadow-[0_0_40px_rgba(56,248,255,0.04)]',
};

export const GlassCard = forwardRef<HTMLDivElement, GlassCardProps>(
  function GlassCard({ variant = 'default', accentColor, className = '', style, children, ...rest }, ref) {
    const variantClass = VARIANT_CLASSES[variant];
    const combinedStyle: React.CSSProperties = {
      ...(variant === 'accent' && accentColor
        ? { borderLeft: `3px solid ${accentColor}` }
        : {}),
      ...style,
    };

    return (
      <div
        ref={ref}
        className={`${BASE} ${variantClass} ${className}`}
        style={combinedStyle}
        {...rest}
      >
        {children}
      </div>
    );
  }
);

export default GlassCard;
