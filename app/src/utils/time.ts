/**
 * 统一时区工具 — 所有时间格式化均通过此模块，确保全项目时区一致。
 *
 * 时区优先级：
 *   1. 环境变量 VITE_TIMEZONE（Vite 编译时注入）
 *   2. 默认值 Asia/Shanghai（北京时间）
 *
 * 用法：
 *   import { timezone, formatTime, formatTimeWithSeconds, formatDateTime, formatDateTimeSeconds } from '@/utils/time';
 */

/** 当前项目统一时区 */
export const timezone: string =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_TIMEZONE) ||
  'Asia/Shanghai';

const LOCALE = 'zh-CN';

/** HH:MM 格式（如 "14:30"） */
export function formatTime(date?: Date | string | number): string {
  const d = date ? new Date(date) : new Date();
  return d.toLocaleTimeString(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  });
}

/** HH:MM:SS 格式（如 "14:30:05"） */
export function formatTimeWithSeconds(date?: Date | string | number): string {
  const d = date ? new Date(date) : new Date();
  return d.toLocaleTimeString(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: timezone,
  });
}

/** 完整日期时间格式（如 "2026/6/5 14:30:05"） */
export function formatDateTime(date: Date | string | number): string {
  const d = new Date(date);
  return d.toLocaleString(LOCALE, { timeZone: timezone });
}

/** YYYY-MM-DD HH:mm:ss 格式（如 "2026-06-05 14:30:05"），使用项目统一时区 */
export function formatDateTimeSeconds(date?: Date | string | number): string {
  const d = date ? new Date(date) : new Date();
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}
