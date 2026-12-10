/**
 * 东财缓存同步：拉取 → 规范化 → 写 parquet（布局对齐 tools/stock-data/cache/em_*）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { code6, hkCode5, isHk } from './codes.js';
import {
  fetchBalanceSheetEm,
  fetchFhpsDetailEm,
  fetchFhpsPeriodEm,
  fetchFxHkdcnycEm,
  fetchHkReportEm,
  fetchMarketMainQuarterEm,
  fetchProfitSheetEm,
  MARKET_KEEP,
} from './em-fetch.js';
import { quarterEnds, marketMainDir } from './em-market.js';
import {
  balanceCachePath,
  dividendCachePath,
  fxHkdcnycPath,
  profitCachePath,
} from './em-cache.js';
import { stockDataCache } from './paths.js';
import { findRepoRoot } from '../shared/paths.js';
import { utcMidnight, writeMetaJson, writeParquetRows, type ColumnSpec } from './parquet-write.js';

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  const t = Date.parse(s);
  if (!Number.isNaN(t)) return new Date(t).toISOString().slice(0, 10);
  return null;
}

function toNum(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

const SKIP_COERCE = new Set([
  'SECUCODE',
  'SECURITY_CODE',
  'SECURITY_NAME_ABBR',
  'ORG_CODE',
  'ORG_TYPE',
  'REPORT_TYPE',
  'REPORT_DATE_NAME',
  'SECURITY_TYPE_CODE',
  'CURRENCY',
  'OPINION_TYPE',
]);

function coerceSheetRows(raw: Record<string, unknown>[]): Record<string, unknown>[] {
  const byDate = new Map<string, Record<string, unknown>>();
  for (const row of raw) {
    const date = toIso(row.REPORT_DATE);
    if (!date) continue;
    const out: Record<string, unknown> = { ...row, REPORT_DATE: utcMidnight(date) };
    for (const [k, v] of Object.entries(row)) {
      if (k === 'REPORT_DATE') continue;
      if (String(k).endsWith('_DATE') || String(k).endsWith('_NAME') || SKIP_COERCE.has(k)) {
        if (String(k).endsWith('_DATE')) out[k] = utcMidnight(toIso(v) || '') ?? v;
        continue;
      }
      if (typeof v === 'string') {
        const n = toNum(v);
        if (n != null) out[k] = n;
      }
    }
    if (out.SECURITY_CODE != null) {
      const d = String(out.SECURITY_CODE).replace(/\D/g, '').slice(-6).padStart(6, '0');
      out.SECURITY_CODE = d;
    }
    byDate.set(date, out);
  }
  return [...byDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([, r]) => r);
}

function sheetSchema(rows: Record<string, unknown>[]): ColumnSpec[] {
  if (!rows.length) return [{ name: 'REPORT_DATE', type: 'TIMESTAMP' }];
  return Object.keys(rows[0]!).map((name) => {
    if (name.endsWith('_DATE') || name === 'REPORT_DATE') return { name, type: 'TIMESTAMP' as const };
    const sample = rows.map((r) => r[name]).find((v) => v != null);
    if (typeof sample === 'number') return { name, type: 'DOUBLE' as const };
    return { name, type: 'STRING' as const };
  });
}

function profitQuarterDir(reportDate: string, repoRoot: string): string {
  const d = reportDate.replace(/-/g, '').slice(0, 8);
  return path.join(stockDataCache(repoRoot), 'em_profit', 'by_quarter', d);
}

export async function syncQuarterlyProfit(
  code: string,
  opts: { force?: boolean; repoRoot?: string } = {},
): Promise<{ path: string; rows: number; cached: boolean }> {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const p = profitCachePath(code, repoRoot);
  if (!opts.force && fs.existsSync(p)) {
    return { path: p, rows: -1, cached: true };
  }
  if (isHk(code)) return syncHkProfit(code, opts);

  const raw = await fetchProfitSheetEm(code);
  const rows = coerceSheetRows(raw);
  writeParquetRows(p, rows, sheetSchema(rows));
  for (const row of rows) {
    const rd = toIso(row.REPORT_DATE);
    if (!rd) continue;
    const qdir = profitQuarterDir(rd, repoRoot);
    writeParquetRows(path.join(qdir, `${code6(code)}.parquet`), [row], sheetSchema([row]));
  }
  writeMetaJson(path.join(path.dirname(p), `${code6(code)}.meta.json`), {
    kind: 'em_profit',
    code: code6(code),
    n_quarters: rows.length,
    max_report: rows.length ? toIso(rows[rows.length - 1]!.REPORT_DATE) : null,
    n_cols: rows[0] ? Object.keys(rows[0]).length : 0,
    source: 'typescript',
  });
  return { path: p, rows: rows.length, cached: false };
}

export async function syncQuarterlyBalance(
  code: string,
  opts: { force?: boolean; repoRoot?: string } = {},
): Promise<{ path: string; rows: number; cached: boolean }> {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const p = balanceCachePath(code, repoRoot);
  if (!opts.force && fs.existsSync(p)) {
    return { path: p, rows: -1, cached: true };
  }
  if (isHk(code)) return syncHkBalance(code, opts);

  const raw = await fetchBalanceSheetEm(code);
  const rows = coerceSheetRows(raw);
  writeParquetRows(p, rows, sheetSchema(rows));
  writeMetaJson(path.join(path.dirname(p), `${code6(code)}.meta.json`), {
    kind: 'em_balance',
    code: code6(code),
    n_quarters: rows.length,
    n_cols: rows[0] ? Object.keys(rows[0]).length : 0,
    source: 'typescript',
  });
  return { path: p, rows: rows.length, cached: false };
}

function pickFhpsCash(row: Record<string, unknown>): number | null {
  for (const k of ['BONUS_IT_RATIO', 'PRETAX_BONUS_RMB', 'ASSIGN_RECORD_RATIO', 'IT_EQUITY_RATIO']) {
    if (k in row) {
      const n = toNum(row[k]);
      if (n != null) return n;
    }
  }
  // fallback: first numeric-looking Chinese-ish already mapped
  return toNum(row['现金分红-现金分红比例']);
}

export async function syncDividends(
  code: string,
  opts: { force?: boolean; repoRoot?: string } = {},
): Promise<{ path: string; rows: number; cached: boolean }> {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  if (isHk(code)) {
    return { path: dividendCachePath(code, repoRoot), rows: 0, cached: true };
  }
  const p = dividendCachePath(code, repoRoot);
  if (!opts.force && fs.existsSync(p)) return { path: p, rows: -1, cached: true };

  const raw = await fetchFhpsDetailEm(code);
  const out: Record<string, unknown>[] = [];
  for (const row of raw) {
    const report = toIso(row.REPORT_DATE);
    const ex = toIso(row.EX_DIVIDEND_DATE ?? row.EX_DIVIDEND_RDATE);
    const status = String(row.ASSIGN_PROGRESS ?? row.IMPL_PLAN_PROFILE ?? '');
    if (!status.includes('实施')) continue;
    const cash10 = pickFhpsCash(row);
    if (cash10 == null || !(cash10 > 0) || !report || !ex) continue;
    out.push({
      report_date: utcMidnight(report),
      cash_per_10: cash10,
      ex_date: utcMidnight(ex),
      status,
      total_share: toNum(row.TOTAL_SHARES ?? row.TOTAL_SHARE),
      cash_per_share: cash10 / 10,
    });
  }
  out.sort((a, b) => String(a.ex_date) < String(b.ex_date) ? -1 : 1);
  writeParquetRows(p, out, [
    { name: 'report_date', type: 'TIMESTAMP' },
    { name: 'cash_per_10', type: 'DOUBLE' },
    { name: 'ex_date', type: 'TIMESTAMP' },
    { name: 'status', type: 'STRING' },
    { name: 'total_share', type: 'DOUBLE' },
    { name: 'cash_per_share', type: 'DOUBLE' },
  ]);
  writeMetaJson(path.join(path.dirname(p), `${code6(code)}.meta.json`), {
    kind: 'em_dividend',
    code: code6(code),
    n_events: out.length,
    source: 'typescript',
  });
  return { path: p, rows: out.length, cached: false };
}

const HK_INCOME: Record<string, string> = {
  营业额: 'TOTAL_OPERATE_INCOME',
  股东应占溢利: 'PARENT_NETPROFIT',
  每股基本盈利: 'BASIC_EPS',
};
const HK_BALANCE: Record<string, string> = {
  股东权益: 'TOTAL_PARENT_EQUITY',
  净资产: 'NET_ASSETS',
};

function pivotHk(
  raw: Record<string, unknown>[],
  mapping: Record<string, string>,
): Record<string, unknown>[] {
  const byDate = new Map<string, Record<string, unknown>>();
  for (const row of raw) {
    const date = toIso(row.REPORT_DATE);
    const item = String(row.STD_ITEM_NAME ?? '');
    const amount = toNum(row.AMOUNT);
    const mapped = mapping[item];
    if (!date || !mapped || amount == null) continue;
    let cur = byDate.get(date);
    if (!cur) {
      cur = {
        REPORT_DATE: utcMidnight(date),
        SECURITY_NAME_ABBR: row.SECURITY_NAME_ABBR ?? null,
      };
      byDate.set(date, cur);
    }
    cur[mapped] = amount;
  }
  return [...byDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([, r]) => r);
}

export async function syncHkProfit(
  code: string,
  opts: { force?: boolean; repoRoot?: string } = {},
): Promise<{ path: string; rows: number; cached: boolean }> {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const p = profitCachePath(code, repoRoot);
  if (!opts.force && fs.existsSync(p)) return { path: p, rows: -1, cached: true };
  const raw = await fetchHkReportEm(code, '利润表');
  const rows = pivotHk(raw, HK_INCOME).map((r) => {
    if (r.PARENT_NETPROFIT != null && r.DEDUCT_PARENT_NETPROFIT == null) {
      r.DEDUCT_PARENT_NETPROFIT = r.PARENT_NETPROFIT;
    }
    r.market = 'hk';
    r.CURRENCY = 'CNY';
    return r;
  });
  if (!rows.length) throw new Error(`无港股利润表: ${code}`);
  writeParquetRows(p, rows, sheetSchema(rows));
  return { path: p, rows: rows.length, cached: false };
}

export async function syncHkBalance(
  code: string,
  opts: { force?: boolean; repoRoot?: string } = {},
): Promise<{ path: string; rows: number; cached: boolean }> {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const p = balanceCachePath(code, repoRoot);
  if (!opts.force && fs.existsSync(p)) return { path: p, rows: -1, cached: true };
  const raw = await fetchHkReportEm(code, '资产负债表');
  const rows = pivotHk(raw, HK_BALANCE).map((r) => {
    if (r.TOTAL_PARENT_EQUITY == null && r.NET_ASSETS != null) r.TOTAL_PARENT_EQUITY = r.NET_ASSETS;
    if (r.SHARE_CAPITAL == null) r.SHARE_CAPITAL = null;
    r.market = 'hk';
    r.CURRENCY = 'CNY';
    return r;
  });
  if (!rows.length) throw new Error(`无港股资产负债表: ${code}`);
  writeParquetRows(p, rows, sheetSchema(rows));
  return { path: p, rows: rows.length, cached: false };
}

export async function syncFxHkdcnyc(
  opts: { force?: boolean; repoRoot?: string } = {},
): Promise<{ path: string; rows: number; cached: boolean }> {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const p = fxHkdcnycPath(repoRoot);
  if (!opts.force && fs.existsSync(p)) return { path: p, rows: -1, cached: true };
  const raw = await fetchFxHkdcnycEm();
  const byDate = new Map<string, number>();
  for (const r of raw) {
    if (r.cny_per_hkd > 0) byDate.set(r.date, r.cny_per_hkd);
  }
  const rows = [...byDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([date, cny_per_hkd]) => ({ date: utcMidnight(date), cny_per_hkd }));
  writeParquetRows(p, rows, [
    { name: 'date', type: 'TIMESTAMP' },
    { name: 'cny_per_hkd', type: 'DOUBLE' },
  ]);
  return { path: p, rows: rows.length, cached: false };
}

export async function syncMarketMainQuarter(
  reportDate: string,
  opts: { force?: boolean; repoRoot?: string } = {},
): Promise<{ path: string; rows: number; cached: boolean }> {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const day = reportDate.slice(0, 10);
  const ymd = day.replace(/-/g, '');
  const p = path.join(marketMainDir(repoRoot), `${ymd}.parquet`);
  if (!opts.force && fs.existsSync(p)) return { path: p, rows: -1, cached: true };
  const raw = await fetchMarketMainQuarterEm(day);
  const rows = raw.map((r) => {
    const out: Record<string, unknown> = {};
    for (const k of MARKET_KEEP) {
      if (!(k in r)) continue;
      if (k === 'REPORT_DATE' || k === 'NOTICE_DATE') out[k] = utcMidnight(toIso(r[k]) || '') ?? null;
      else if (k === 'SECURITY_CODE') out[k] = String(r[k] ?? '').padStart(6, '0');
      else if (k === 'SECURITY_NAME_ABBR') out[k] = r[k] == null ? null : String(r[k]);
      else out[k] = toNum(r[k]);
    }
    return out;
  });
  // drop dup
  const map = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    const code = String(r.SECURITY_CODE || '');
    const rd = toIso(r.REPORT_DATE) || '';
    if (code && rd) map.set(`${code}|${rd}`, r);
  }
  const uniq = [...map.values()];
  writeParquetRows(
    p,
    uniq,
    MARKET_KEEP.map((name) =>
      name === 'REPORT_DATE' || name === 'NOTICE_DATE'
        ? { name, type: 'TIMESTAMP' as const }
        : name === 'SECURITY_CODE' || name === 'SECURITY_NAME_ABBR'
          ? { name, type: 'STRING' as const }
          : { name, type: 'DOUBLE' as const },
    ),
  );
  return { path: p, rows: uniq.length, cached: false };
}

export async function syncMarketMainRange(
  opts: { start?: string; end?: string; force?: boolean; repoRoot?: string; concurrency?: number } = {},
): Promise<{ dates: string[]; fetched: number; cached: number }> {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const dates = quarterEnds(opts.start || '2014-12-31', opts.end);
  const concurrency = Math.max(1, opts.concurrency ?? 3);
  let fetched = 0;
  let cached = 0;
  let i = 0;
  async function worker() {
    while (i < dates.length) {
      const idx = i++;
      const day = dates[idx]!;
      const r = await syncMarketMainQuarter(day, { force: opts.force, repoRoot });
      if (r.cached) cached++;
      else fetched++;
      console.error(`${idx + 1}/${dates.length} ${day} rows=${r.rows} ${r.cached ? 'cache' : 'fetch'}`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, dates.length) }, () => worker()));
  return { dates, fetched, cached };
}

/** 同步一只股票的利润表+资产负债表+分红（A）或港股两表。 */
export async function syncSymbolFundamentals(
  code: string,
  opts: { force?: boolean; repoRoot?: string } = {},
): Promise<Record<string, unknown>> {
  const profit = await syncQuarterlyProfit(code, opts);
  const balance = await syncQuarterlyBalance(code, opts);
  const dividend = isHk(code) ? { path: '', rows: 0, cached: true } : await syncDividends(code, opts);
  return { code, profit, balance, dividend };
}

export function dividendPeriodPath(reportYmd: string, repoRoot = findRepoRoot()): string {
  return path.join(stockDataCache(repoRoot), 'em_dividend', 'by_period', `${reportYmd}.parquet`);
}

export async function syncPeriodDividends(
  reportDate: string,
  opts: { force?: boolean; repoRoot?: string } = {},
): Promise<{ path: string; rows: number; cached: boolean }> {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const key = reportDate.replace(/-/g, '').slice(0, 8);
  const p = dividendPeriodPath(key, repoRoot);
  if (!opts.force && fs.existsSync(p)) return { path: p, rows: -1, cached: true };
  const raw = await fetchFhpsPeriodEm(key);
  const out: Record<string, unknown>[] = [];
  for (const row of raw) {
    const code = String(row.SECURITY_CODE ?? '')
      .replace(/\D/g, '')
      .slice(-6)
      .padStart(6, '0');
    const cash10 = pickFhpsCash(row);
    const ex = toIso(row.EX_DIVIDEND_DATE ?? row.EX_DIVIDEND_RDATE);
    const status = String(row.ASSIGN_PROGRESS ?? '');
    if (!/^\d{6}$/.test(code) || cash10 == null || !(cash10 > 0) || !ex || !status.includes('实施')) continue;
    out.push({
      code,
      name: String(row.SECURITY_NAME_ABBR ?? '').replace(/ /g, ''),
      report_date: utcMidnight(`${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`),
      cash_per_share: cash10 / 10,
      ex_date: utcMidnight(ex),
      status,
    });
  }
  out.sort((a, b) => (String(a.code) < String(b.code) ? -1 : 1));
  writeParquetRows(p, out, [
    { name: 'code', type: 'STRING' },
    { name: 'name', type: 'STRING' },
    { name: 'report_date', type: 'TIMESTAMP' },
    { name: 'cash_per_share', type: 'DOUBLE' },
    { name: 'ex_date', type: 'TIMESTAMP' },
    { name: 'status', type: 'STRING' },
  ]);
  return { path: p, rows: out.length, cached: false };
}
