/**
 * 只读东财全市场按季主要指标缓存（tools/stock-data/cache/em_market/main/*.parquet）。
 * 对齐 em_market_quarter.load_market_main_range；不请求网络。
 */
import fs from 'node:fs';
import path from 'node:path';
import { parquetReadObjects, asyncBufferFromFile } from 'hyparquet';
import { findRepoRoot } from '../shared/paths.js';
import { stockDataCache } from './paths.js';

export interface MarketMainRow {
  SECURITY_CODE: string;
  SECURITY_NAME_ABBR?: string | null;
  REPORT_DATE: string;
  NOTICE_DATE?: string | null;
  KCFJCXSYJLR: number | null;
  PARENTNETPROFIT: number | null;
  TOTALOPERATEREVE: number | null;
  BPS: number | null;
  TOTAL_SHARE: number | null;
  A_FREE_SHARE?: number | null;
  [key: string]: unknown;
}

function toNum(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'bigint') return Number(v);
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

export function marketMainDir(repoRoot = findRepoRoot()): string {
  return path.join(stockDataCache(repoRoot), 'em_market', 'main');
}

/** 日历季末列表（ISO），对齐 pandas period_range Q end。 */
export function quarterEnds(start = '2014-12-31', end?: string): string[] {
  const endIso = (end || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const out: string[] = [];
  // start from start's quarter end
  const startY = Number(start.slice(0, 4));
  const startM = Number(start.slice(5, 7));
  const qMonths = [3, 6, 9, 12];
  let y = startY;
  let qi = qMonths.findIndex((m) => m >= startM);
  if (qi < 0) {
    y++;
    qi = 0;
  }
  while (true) {
    const m = qMonths[qi]!;
    const day = m === 3 || m === 12 ? 31 : 30;
    const iso = `${y}-${String(m).padStart(2, '0')}-${day}`;
    if (iso > endIso) break;
    // only completed quarters relative to end: if end is mid-quarter, last completed is previous
    out.push(iso);
    qi++;
    if (qi >= qMonths.length) {
      qi = 0;
      y++;
    }
  }
  // Drop current incomplete quarter if end is before that quarter's end
  if (out.length) {
    const last = out[out.length - 1]!;
    if (endIso < last) out.pop();
  }
  return out;
}

async function readParquet(filePath: string): Promise<Record<string, unknown>[]> {
  if (!fs.existsSync(filePath)) return [];
  const file = await asyncBufferFromFile(filePath);
  return (await parquetReadObjects({ file })) as Record<string, unknown>[];
}

function normalizeRow(raw: Record<string, unknown>): MarketMainRow | null {
  const code = String(raw.SECURITY_CODE ?? '').padStart(6, '0');
  const report = toDateIso(raw.REPORT_DATE);
  if (!/^\d{6}$/.test(code) || !report) return null;
  return {
    SECURITY_CODE: code,
    SECURITY_NAME_ABBR: raw.SECURITY_NAME_ABBR == null ? null : String(raw.SECURITY_NAME_ABBR),
    REPORT_DATE: report,
    NOTICE_DATE: toDateIso(raw.NOTICE_DATE),
    KCFJCXSYJLR: toNum(raw.KCFJCXSYJLR),
    PARENTNETPROFIT: toNum(raw.PARENTNETPROFIT),
    TOTALOPERATEREVE: toNum(raw.TOTALOPERATEREVE),
    BPS: toNum(raw.BPS),
    TOTAL_SHARE: toNum(raw.TOTAL_SHARE),
    A_FREE_SHARE: toNum(raw.A_FREE_SHARE),
  };
}

/** 只读合并本地按季 parquet；缺文件跳过。 */
export async function loadMarketMainRange(
  start = '2014-12-31',
  end?: string,
  repoRoot = findRepoRoot(),
): Promise<MarketMainRow[]> {
  const dir = marketMainDir(repoRoot);
  const frames: MarketMainRow[] = [];
  for (const day of quarterEnds(start, end)) {
    const file = path.join(dir, `${day.replace(/-/g, '')}.parquet`);
    const rows = await readParquet(file);
    for (const raw of rows) {
      const n = normalizeRow(raw);
      if (n) frames.push(n);
    }
  }
  // drop_duplicates SECURITY_CODE+REPORT_DATE keep last
  const map = new Map<string, MarketMainRow>();
  for (const r of frames) {
    map.set(`${r.SECURITY_CODE}|${r.REPORT_DATE}`, r);
  }
  return [...map.values()].sort((a, b) =>
    a.SECURITY_CODE !== b.SECURITY_CODE
      ? a.SECURITY_CODE < b.SECURITY_CODE
        ? -1
        : 1
      : a.REPORT_DATE < b.REPORT_DATE
        ? -1
        : 1,
  );
}
