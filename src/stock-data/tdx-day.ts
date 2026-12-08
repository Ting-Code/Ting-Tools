import fs from 'node:fs';
import path from 'node:path';
import { code6, hkCode5, isHk, toExchange } from './codes.js';
import { tdxVipdoc } from './paths.js';
import type { DailyBar } from './types.js';

const REC_SIZE = 32;
const MARKET_DIRS = ['sh', 'sz', 'bj'] as const;

function yyyymmddToIso(dateI: number): string | null {
  const s = String(dateI);
  if (!/^\d{8}$/.test(s)) return null;
  const iso = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  const dt = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return null;
  if (dt.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

function marketAndDigits(code: string): { market: string; digits: string } {
  const digits = code6(code);
  const exch = toExchange(digits);
  return { market: exch.split('.')[0]!, digits };
}

export function dayFilePath(code: string, vipdoc?: string | null): string {
  if (isHk(code)) return hkDayFilePath(code, vipdoc);
  const root = vipdoc ?? tdxVipdoc();
  if (!root) throw new Error('未找到通达信 vipdoc，请设置 TDX_DIR / TDX_VIPDOC');
  const { market, digits } = marketAndDigits(code);
  const p = path.join(root, market, 'lday', `${market}${digits}.day`);
  if (!fs.existsSync(p) || !fs.statSync(p).isFile()) throw new Error(`无日线文件: ${p}`);
  return p;
}

export function hkDayFilePath(code: string, vipdoc?: string | null): string {
  const root = vipdoc ?? tdxVipdoc();
  if (!root) throw new Error('未找到通达信 vipdoc，请设置 TDX_DIR / TDX_VIPDOC');
  const code5 = hkCode5(code);
  const p = path.join(root, 'ds', 'lday', `31#${code5}.day`);
  if (!fs.existsSync(p) || !fs.statSync(p).isFile()) throw new Error(`无港股日线文件: ${p}`);
  return p;
}

/** A 股：date u4, OHLC u4（分）, amount f4, volume u4, pad u4 */
export function parseAShareDayRaw(raw: Buffer): DailyBar[] {
  if (raw.length < REC_SIZE || raw.length % REC_SIZE !== 0) return [];
  const n = raw.length / REC_SIZE;
  const out: DailyBar[] = [];
  for (let i = 0; i < n; i++) {
    const o = i * REC_SIZE;
    const dateI = raw.readUInt32LE(o);
    const open = raw.readUInt32LE(o + 4) / 100;
    const high = raw.readUInt32LE(o + 8) / 100;
    const low = raw.readUInt32LE(o + 12) / 100;
    const close = raw.readUInt32LE(o + 16) / 100;
    const amount = raw.readFloatLE(o + 20);
    const volume = raw.readUInt32LE(o + 24);
    const date = yyyymmddToIso(dateI);
    if (!date || Number.isNaN(close)) continue;
    out.push({ date, open, high, low, close, volume, amount });
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out;
}

/** 港股：date u4, OHLC f4, amount f4, volume u4, pad u4 */
export function parseHkDayRaw(raw: Buffer): DailyBar[] {
  if (raw.length < REC_SIZE || raw.length % REC_SIZE !== 0) return [];
  const n = raw.length / REC_SIZE;
  const out: DailyBar[] = [];
  for (let i = 0; i < n; i++) {
    const o = i * REC_SIZE;
    const dateI = raw.readUInt32LE(o);
    const open = raw.readFloatLE(o + 4);
    const high = raw.readFloatLE(o + 8);
    const low = raw.readFloatLE(o + 12);
    const close = raw.readFloatLE(o + 16);
    const amount = raw.readFloatLE(o + 20);
    const volume = raw.readUInt32LE(o + 24);
    const date = yyyymmddToIso(dateI);
    if (!date || Number.isNaN(close)) continue;
    out.push({ date, open, high, low, close, volume, amount });
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out;
}

export function readDayFile(filePath: string): DailyBar[] {
  return parseAShareDayRaw(fs.readFileSync(filePath));
}

export function readHkDayFile(filePath: string): DailyBar[] {
  return parseHkDayRaw(fs.readFileSync(filePath));
}

export function fetchTdxDaily(
  code: string,
  opts: { startDate?: string | null; endDate?: string | null; vipdoc?: string | null } = {},
): DailyBar[] {
  const filePath = dayFilePath(code, opts.vipdoc);
  let bars = isHk(code) ? readHkDayFile(filePath) : readDayFile(filePath);
  if (opts.startDate) bars = bars.filter((b) => b.date >= opts.startDate!);
  if (opts.endDate) bars = bars.filter((b) => b.date <= opts.endDate!);
  return bars;
}

export type BoardId = 'main' | 'star' | 'chinext' | 'bse';

export function classifyBoard(market: string, code: string): BoardId | null {
  if (market === 'sh') {
    if (code.startsWith('000') || code.startsWith('880') || code.startsWith('90')) return null;
    if (code.startsWith('688') || code.startsWith('689')) return 'star';
    if (code.startsWith('60') || code.startsWith('68')) return 'main';
    return null;
  }
  if (market === 'sz') {
    if (code.startsWith('399')) return null;
    if (code.startsWith('300') || code.startsWith('301')) return 'chinext';
    if (code.startsWith('000') || code.startsWith('001') || code.startsWith('002') || code.startsWith('003')) {
      return 'main';
    }
    return null;
  }
  if (market === 'bj') {
    if (code.startsWith('8') || code.startsWith('4') || code.startsWith('92')) return 'bse';
    return null;
  }
  return null;
}

export function listDayFiles(vipdoc?: string | null): Array<{ market: string; code: string; path: string }> {
  const root = vipdoc ? path.resolve(vipdoc) : tdxVipdoc();
  if (!root) throw new Error('未找到通达信 vipdoc');
  const out: Array<{ market: string; code: string; path: string }> = [];
  for (const m of MARKET_DIRS) {
    const d = path.join(root, m, 'lday');
    if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) continue;
    for (const name of fs.readdirSync(d)) {
      if (!name.startsWith(m) || !name.endsWith('.day')) continue;
      const stem = name.slice(0, -4);
      if (stem.length < 8) continue;
      const c = stem.slice(2, 8);
      if (/^\d{6}$/.test(c)) out.push({ market: m, code: c, path: path.join(d, name) });
    }
  }
  return out;
}
