import path from 'node:path';
import { isHk } from './codes.js';
import { applyAdjust } from './adjust.js';
import { loadXdxr } from './gbbq.js';
import { fetchTdxDaily, readDayFile } from './tdx-day.js';
import { tdxVipdoc } from './paths.js';
import type { DailyBar } from './types.js';

const INDEX_MARKET: Record<string, string> = {
  '000001': 'sh',
  '000016': 'sh',
  '000300': 'sh',
  '000680': 'sh',
  '000688': 'sh',
  '000905': 'sh',
  '000852': 'sh',
  '399001': 'sz',
  '399005': 'sz',
  '399006': 'sz',
  '399102': 'sz',
  '399673': 'sz',
};

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 日线 OHLCV。与 Python market.fetch_daily 对齐：
 * - 默认 start 2015-01-01，end 今天
 * - adjust: qfq（默认）| hfq | bfq/none
 * - 港股不做 gbbq 复权；阶段 2 暂不实现「未收盘去当天」裁剪（对照测试请用历史区间）
 */
export async function fetchDaily(
  code: string,
  opts: { startDate?: string; endDate?: string | null; adjust?: string } = {},
): Promise<DailyBar[]> {
  const startDate = opts.startDate ?? '2015-01-01';
  const endDate = opts.endDate ?? todayIso();
  const adjust = opts.adjust ?? 'qfq';
  const howMap: Record<string, string> = { '1': 'bfq', '2': 'qfq', '3': 'hfq' };
  const how = howMap[String(adjust)] ?? adjust;

  let full = fetchTdxDaily(code, { startDate: null, endDate });
  if (!full.length) throw new Error(`no daily bars for ${code}`);

  if (isHk(code)) {
    // 港股通达信日线为不复权成交价
  } else if (how !== 'bfq' && how !== 'none' && how !== '') {
    const xdxr = await loadXdxr(code, 1);
    full = applyAdjust(full, xdxr, how);
  }

  return full.filter((b) => b.date >= startDate);
}

function indexLocation(code: string): { market: string; digits: string } {
  const raw = code.trim().toLowerCase();
  if (raw.length >= 8 && ['sh', 'sz', 'bj'].includes(raw.slice(0, 2)) && /^\d{6}$/.test(raw.slice(2, 8))) {
    return { market: raw.slice(0, 2), digits: raw.slice(2, 8) };
  }
  const digits = raw.replace(/\D/g, '');
  const market = INDEX_MARKET[digits];
  if (digits.length !== 6 || !market) {
    throw new Error(`无法识别指数: ${code}。请用 sh000300、sz399006 这种带市场的代码。`);
  }
  return { market, digits };
}

export function fetchIndexDaily(
  code: string,
  opts: { startDate?: string; endDate?: string | null } = {},
): DailyBar[] {
  const startDate = opts.startDate ?? '2015-01-01';
  const endDate = opts.endDate ?? todayIso();
  const { market, digits } = indexLocation(code);
  const root = tdxVipdoc();
  if (!root) throw new Error('未找到通达信 vipdoc，请设置 TDX_DIR / TDX_VIPDOC');
  const filePath = path.join(root, market, 'lday', `${market}${digits}.day`);
  const full = readDayFile(filePath);
  if (!full.length) throw new Error(`no daily bars for index ${market}${digits}`);
  return full.filter((b) => b.date >= startDate && b.date <= endDate);
}
