/**
 * 只读东财本地 parquet 缓存（tools/stock-data/cache/em_*）。
 * 不请求网络；无文件则报错，提示先用 stock-data sync-em 刷新。
 * 港股：em_hk_profit / em_hk_balance；汇率：em_fx/HKDCNYC。
 */
import fs from 'node:fs';
import path from 'node:path';
import { parquetReadObjects, asyncBufferFromFile } from 'hyparquet';
import { code6, hkCode5, isHk } from './codes.js';
import { stockDataCache } from './paths.js';
import { findRepoRoot } from '../shared/paths.js';

function toNum(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toDateIso(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  if (typeof v === 'number' || typeof v === 'bigint') {
    const s = String(v);
    if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  return null;
}

async function readParquetObjects(filePath: string): Promise<Record<string, unknown>[]> {
  if (!fs.existsSync(filePath)) return [];
  const file = await asyncBufferFromFile(filePath);
  return (await parquetReadObjects({ file })) as Record<string, unknown>[];
}

export interface ProfitRow {
  REPORT_DATE: string;
  TOTAL_OPERATE_INCOME: number | null;
  PARENT_NETPROFIT: number | null;
  DEDUCT_PARENT_NETPROFIT: number | null;
  BASIC_EPS: number | null;
  [key: string]: unknown;
}

export interface BalanceRow {
  REPORT_DATE: string;
  TOTAL_PARENT_EQUITY: number | null;
  SHARE_CAPITAL: number | null;
  [key: string]: unknown;
}

export interface DividendRow {
  report_date: string;
  ex_date: string | null;
  cash_per_share: number;
  cash_per_10?: number | null;
  status?: string | null;
}

export interface FxRow {
  date: string;
  cny_per_hkd: number;
}

export function profitCachePath(code: string, repoRoot = findRepoRoot()): string {
  if (isHk(code)) {
    return path.join(stockDataCache(repoRoot), 'em_hk_profit', 'by_code', `${hkCode5(code)}.parquet`);
  }
  return path.join(stockDataCache(repoRoot), 'em_profit', 'by_code', `${code6(code)}.parquet`);
}

export function balanceCachePath(code: string, repoRoot = findRepoRoot()): string {
  if (isHk(code)) {
    return path.join(stockDataCache(repoRoot), 'em_hk_balance', 'by_code', `${hkCode5(code)}.parquet`);
  }
  return path.join(stockDataCache(repoRoot), 'em_balance', 'by_code', `${code6(code)}.parquet`);
}

export function dividendCachePath(code: string, repoRoot = findRepoRoot()): string {
  const c = code6(code);
  return path.join(stockDataCache(repoRoot), 'em_dividend', 'by_code', `${c}.parquet`);
}

export function fxHkdcnycPath(repoRoot = findRepoRoot()): string {
  return path.join(stockDataCache(repoRoot), 'em_fx', 'HKDCNYC.parquet');
}

function normalizeProfitRows(rows: Record<string, unknown>[]): ProfitRow[] {
  const out: ProfitRow[] = [];
  for (const r of rows) {
    const date = toDateIso(r.REPORT_DATE);
    if (!date) continue;
    out.push({
      ...r,
      REPORT_DATE: date,
      TOTAL_OPERATE_INCOME: toNum(r.TOTAL_OPERATE_INCOME),
      PARENT_NETPROFIT: toNum(r.PARENT_NETPROFIT),
      DEDUCT_PARENT_NETPROFIT: toNum(r.DEDUCT_PARENT_NETPROFIT),
      BASIC_EPS: toNum(r.BASIC_EPS),
    });
  }
  out.sort((a, b) => (a.REPORT_DATE < b.REPORT_DATE ? -1 : a.REPORT_DATE > b.REPORT_DATE ? 1 : 0));
  const byDate = new Map<string, ProfitRow>();
  for (const row of out) byDate.set(row.REPORT_DATE, row);
  return [...byDate.values()].sort((a, b) => (a.REPORT_DATE < b.REPORT_DATE ? -1 : 1));
}

function normalizeBalanceRows(rows: Record<string, unknown>[]): BalanceRow[] {
  const out: BalanceRow[] = [];
  for (const r of rows) {
    const date = toDateIso(r.REPORT_DATE);
    if (!date) continue;
    out.push({
      ...r,
      REPORT_DATE: date,
      TOTAL_PARENT_EQUITY: toNum(r.TOTAL_PARENT_EQUITY),
      SHARE_CAPITAL: toNum(r.SHARE_CAPITAL),
    });
  }
  const byDate = new Map<string, BalanceRow>();
  for (const row of out) byDate.set(row.REPORT_DATE, row);
  return [...byDate.values()].sort((a, b) => (a.REPORT_DATE < b.REPORT_DATE ? -1 : 1));
}

export async function readQuarterlyProfit(code: string): Promise<ProfitRow[]> {
  const p = profitCachePath(code);
  if (!fs.existsSync(p)) {
    throw new Error(
      isHk(code)
        ? `无港股利润表缓存: ${p}（请先 npm run ting -- stock-data sync-em symbol <港股代码> --force）`
        : `无利润表缓存: ${p}（请先 npm run ting -- stock-data sync-em symbol <代码> --force）`,
    );
  }
  return normalizeProfitRows(await readParquetObjects(p));
}

export async function readQuarterlyBalance(code: string): Promise<BalanceRow[]> {
  const p = balanceCachePath(code);
  if (!fs.existsSync(p)) {
    throw new Error(
      isHk(code) ? `无港股资产负债表缓存: ${p}` : `无资产负债表缓存: ${p}`,
    );
  }
  return normalizeBalanceRows(await readParquetObjects(p));
}

export async function readDividends(code: string): Promise<DividendRow[]> {
  if (isHk(code)) return [];
  const p = dividendCachePath(code);
  if (!fs.existsSync(p)) return [];
  const rows = await readParquetObjects(p);
  const out: DividendRow[] = [];
  for (const r of rows) {
    const report = toDateIso(r.report_date);
    if (!report) continue;
    const cash =
      toNum(r.cash_per_share) ??
      (toNum(r.cash_per_10) != null ? toNum(r.cash_per_10)! / 10 : null);
    if (cash == null || !(cash > 0)) continue;
    out.push({
      report_date: report,
      ex_date: toDateIso(r.ex_date),
      cash_per_share: cash,
      cash_per_10: toNum(r.cash_per_10),
      status: r.status == null ? null : String(r.status),
    });
  }
  return out;
}

/** 港币人民币中间价（1 港元兑人民币）。只读本地 em_fx/HKDCNYC.parquet。 */
export async function readFxHkdcnyc(repoRoot = findRepoRoot()): Promise<FxRow[]> {
  const p = fxHkdcnycPath(repoRoot);
  if (!fs.existsSync(p)) {
    throw new Error(`无汇率缓存: ${p}（请先 npm run ting -- stock-data sync-em fx --force）`);
  }
  const rows = await readParquetObjects(p);
  const out: FxRow[] = [];
  for (const r of rows) {
    const date = toDateIso(r.date);
    const rate = toNum(r.cny_per_hkd);
    if (!date || rate == null || !(rate > 0)) continue;
    out.push({ date, cny_per_hkd: rate });
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const byDate = new Map<string, FxRow>();
  for (const row of out) byDate.set(row.date, row);
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** 不晚于 day 的最近中间价。 */
export function fxOnOrBefore(fx: FxRow[], day: string): number | null {
  let hit: number | null = null;
  for (const r of fx) {
    if (r.date <= day) hit = r.cny_per_hkd;
    else break;
  }
  return hit != null && hit > 0 ? hit : null;
}
