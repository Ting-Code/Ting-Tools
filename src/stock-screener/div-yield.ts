/** 全 A 股息率（对齐 tools/stock-screener/src/analysis.py a_share_dividend_yield + scripts/div_yield.py）。只读本地通达信日线与东财 by_period 缓存。 */
import fs from 'node:fs';
import path from 'node:path';
import { parquetReadObjects, asyncBufferFromFile } from 'hyparquet';
import { stockDataCache } from '../stock-data/paths.js';
import { classifyBoard, listDayFiles, readDayFile } from '../stock-data/tdx-day.js';
import { loadSecurityNames } from '../stock-data/names.js';
import { findRepoRoot } from '../shared/paths.js';
import { completedQuarterEnds } from './analysis.js';

export interface PriceRow {
  code: string;
  asof: string;
  close: number;
}

export interface PeriodDividendRow {
  code: string;
  name: string;
  report_key: string;
  cash_per_share: number;
  ex_date: string | null;
}

export interface DivYieldRow {
  code: string;
  name: string;
  asof: string;
  close: number;
  dps: number;
  div_yield_pct: number | null;
  quarters: string;
  dpsByQuarter: Record<string, number>;
}

function toDateIso(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // parquet 日期按 UTC 读出；用 UTC 取日，避免本地时区偏移
    return v.toISOString().slice(0, 10);
  }
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  return null;
}

function zfill6(code: unknown): string {
  return String(code).padStart(6, '0');
}

/** 全 A 最新一根不复权收盘。 */
export function fetchAShareLastClose(): PriceRow[] {
  const rows: PriceRow[] = [];
  for (const f of listDayFiles()) {
    if (classifyBoard(f.market, f.code) === null) continue;
    const bars = readDayFile(f.path);
    if (!bars.length) continue;
    const last = bars[bars.length - 1]!;
    rows.push({ code: f.code, asof: last.date, close: last.close });
  }
  return rows;
}

export async function readPeriodCashDividends(reportKey: string, repoRoot = findRepoRoot()): Promise<PeriodDividendRow[]> {
  const p = path.join(stockDataCache(repoRoot), 'em_dividend', 'by_period', `${reportKey}.parquet`);
  if (!fs.existsSync(p)) return [];
  const file = await asyncBufferFromFile(p);
  const raw = (await parquetReadObjects({ file })) as Record<string, unknown>[];
  return raw.map((r) => ({
    code: zfill6(r.code),
    name: r.name == null ? '' : String(r.name),
    report_key: (toDateIso(r.report_date) ?? '').replace(/-/g, ''),
    cash_per_share: Number(r.cash_per_share),
    ex_date: toDateIso(r.ex_date),
  }));
}

/** pandas Series.mode()：出现次数最多；并列时取较小值。 */
export function modeIso(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | null = null;
  let bestN = -1;
  for (const [v, n] of [...counts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (n > bestN) {
      best = v;
      bestN = n;
    }
  }
  return best!;
}

export function aShareDividendYield(prices: PriceRow[], dividends: PeriodDividendRow[]): { rows: DivYieldRow[]; keys: string[] } {
  if (!prices.length) return { rows: [], keys: [] };
  const norm = prices.map((p) => ({ code: zfill6(p.code), asof: p.asof, close: p.close }));
  const asofMode = modeIso(norm.map((p) => p.asof));
  const keys = completedQuarterEnds(asofMode, 4).map((q) => q.replace(/-/g, ''));

  const cash = new Map<string, Map<string, number>>();
  const asofMap = new Map<string, string>();
  for (const p of norm) if (!asofMap.has(p.code)) asofMap.set(p.code, p.asof);
  for (const d of dividends) {
    if (!keys.includes(d.report_key)) continue;
    if (!d.ex_date) continue;
    if (!(d.cash_per_share > 0)) continue;
    const priceAsof = asofMap.get(d.code);
    if (!priceAsof) continue;
    if (!(d.ex_date <= priceAsof)) continue;
    let m = cash.get(d.code);
    if (!m) {
      m = new Map();
      cash.set(d.code, m);
    }
    m.set(d.report_key, (m.get(d.report_key) ?? 0) + d.cash_per_share);
  }

  const rows: DivYieldRow[] = norm.map((p) => {
    const dpsByQuarter: Record<string, number> = {};
    let dps = 0;
    for (const key of keys) {
      const v = cash.get(p.code)?.get(key) ?? 0;
      dpsByQuarter[key] = v;
      dps += v;
    }
    const y = p.close > 0 ? (dps / p.close) * 100 : null;
    return {
      code: p.code,
      name: '',
      asof: p.asof,
      close: p.close,
      dps,
      div_yield_pct: y,
      quarters: keys.join(','),
      dpsByQuarter,
    };
  });

  rows.sort((a, b) => {
    const an = a.div_yield_pct == null || Number.isNaN(a.div_yield_pct);
    const bn = b.div_yield_pct == null || Number.isNaN(b.div_yield_pct);
    if (an && bn) return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
    if (an) return 1;
    if (bn) return -1;
    if (b.div_yield_pct! !== a.div_yield_pct!) return b.div_yield_pct! - a.div_yield_pct!;
    return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
  });
  return { rows, keys };
}

export async function buildDivYieldTable(repoRoot = findRepoRoot()): Promise<{ rows: DivYieldRow[]; keys: string[]; asof: string }> {
  const prices = fetchAShareLastClose();
  if (!prices.length) throw new Error('没有读到日线收盘价');
  const asof = modeIso(prices.map((p) => p.asof));
  const keys = completedQuarterEnds(asof, 4).map((q) => q.replace(/-/g, ''));
  const dividends: PeriodDividendRow[] = [];
  const names = new Map<string, string>();
  for (const key of keys) {
    const part = await readPeriodCashDividends(key, repoRoot);
    for (const d of part) {
      dividends.push(d);
      if (d.name && !names.has(d.code)) names.set(d.code, d.name);
    }
  }
  const { rows } = aShareDividendYield(prices, dividends);
  const local = loadSecurityNames();
  for (const r of rows) r.name = local.get(r.code) || names.get(r.code) || '';
  return { rows, keys, asof };
}

/**
 * pandas to_csv(float_format="%.6f") 与 C printf 一样按二进制精确值做「四舍六入五成双」。
 * JS toFixed 在恰好一半时总是进位；用 toFixed(20) 展开判断是否精确半值，再按前一位奇偶决定。
 */
function f6(v: number | null): string {
  if (v == null || Number.isNaN(v)) return '';
  const neg = v < 0;
  const expanded = Math.abs(v).toFixed(100);
  const [intStr, frac = ''] = expanded.split('.');
  const keep = frac.slice(0, 6).padEnd(6, '0');
  const seventh = frac[6] ?? '0';
  const rest = frac.slice(7).replace(/0+$/, '');
  let scaled = BigInt(intStr!) * 1000000n + BigInt(keep);
  if (seventh > '5' || (seventh === '5' && rest !== '')) {
    scaled += 1n;
  } else if (seventh === '5') {
    if (scaled % 2n === 1n) scaled += 1n;
  }
  const s = scaled.toString().padStart(7, '0');
  const out = `${s.slice(0, -6)}.${s.slice(-6)}`;
  return (neg && scaled !== 0n ? '-' : '') + out;
}

function csvCell(s: string): string {
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function divYieldCsv(rows: DivYieldRow[], keys: string[]): string {
  // 列顺序对齐 Python：prices 原列 + 逐季 dps_<报告期> + dps + quarters + div_yield_pct
  const header = ['code', 'name', 'asof', 'close', ...keys.map((k) => `dps_${k}`), 'dps', 'quarters', 'div_yield_pct'];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.code,
        csvCell(r.name),
        r.asof,
        f6(r.close),
        ...keys.map((k) => f6(r.dpsByQuarter[k] ?? 0)),
        f6(r.dps),
        csvCell(r.quarters),
        f6(r.div_yield_pct),
      ].join(','),
    );
  }
  return '\uFEFF' + lines.join('\n') + '\n';
}
