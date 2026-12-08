/**
 * 官方 PE/PB/股息率口径（对齐 tools/stock-screener/src/analysis.py）。
 * A 股 + 港股完整路径（港股：BASIC_EPS 反推股本、HKDCNYC 折人民币、股息率留空）。
 */
import type { DailyBar } from '../stock-data/types.js';
import type { DividendRow, FxRow } from '../stock-data/em-cache.js';
import { fxOnOrBefore } from '../stock-data/em-cache.js';

export interface FundamentalRow {
  REPORT_DATE: string;
  TOTAL_OPERATE_INCOME: number | null;
  PARENT_NETPROFIT: number | null;
  DEDUCT_PARENT_NETPROFIT: number | null;
  BASIC_EPS?: number | null;
  TOTAL_PARENT_EQUITY: number | null;
  SHARE_CAPITAL: number | null;
  revenue_q: number | null;
  parent_np_q: number | null;
  deduct_np_q: number | null;
  deduct_np_ttm: number | null;
  revenue_ttm: number | null;
  market?: 'a' | 'hk';
}

export interface ValuationPoint {
  quarter_end: string;
  anchor_date: string;
  price: number;
  incomplete_quarter: boolean;
  prev_report_date: string;
  pe: number | null;
  pe_ttm_deduct: number | null;
  pb: number | null;
  div_yield_pct: number | null;
  deduct_np_q: number;
  revenue_q: number | null;
  SHARE_CAPITAL: number;
  TOTAL_PARENT_EQUITY: number;
  fx_cny_per_hkd?: number | null;
  price_cny?: number | null;
}

export interface Snapshot {
  asof: string;
  price: number;
  pe: number | null;
  pe_ttm_deduct: number | null;
  pb: number | null;
  div_yield_pct: number | null;
  report_date: string | null;
  market: 'a' | 'hk';
  fx_cny_per_hkd?: number | null;
  price_cny?: number | null;
}

function parseIso(d: string): Date {
  return new Date(`${d}T00:00:00Z`);
}

function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** 日历季末（UTC 日） */
export function quarterEndFor(dateIso: string): string {
  const d = parseIso(dateIso);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth(); // 0-11
  const qEndMonth = m <= 2 ? 2 : m <= 5 ? 5 : m <= 8 ? 8 : 11;
  const day = qEndMonth === 2 ? 31 : qEndMonth === 5 ? 30 : qEndMonth === 8 ? 30 : 31;
  return toIso(new Date(Date.UTC(y, qEndMonth, day)));
}

export function prevQuarterEnd(qEndIso: string): string {
  const d = parseIso(qEndIso);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  if (m === 2) return toIso(new Date(Date.UTC(y - 1, 11, 31)));
  if (m === 5) return toIso(new Date(Date.UTC(y, 2, 31)));
  if (m === 8) return toIso(new Date(Date.UTC(y, 5, 30)));
  return toIso(new Date(Date.UTC(y, 8, 30)));
}

export function addQuartersEnd(qEndIso: string, n: number): string {
  let cur = qEndIso;
  if (n >= 0) {
    for (let i = 0; i < n; i++) {
      const d = parseIso(cur);
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      if (m === 2) cur = toIso(new Date(Date.UTC(y, 5, 30)));
      else if (m === 5) cur = toIso(new Date(Date.UTC(y, 8, 30)));
      else if (m === 8) cur = toIso(new Date(Date.UTC(y, 11, 31)));
      else cur = toIso(new Date(Date.UTC(y + 1, 2, 31)));
    }
  } else {
    for (let i = 0; i < -n; i++) cur = prevQuarterEnd(cur);
  }
  return cur;
}

/** 股价日之前已经结束的最近 n 个报告期季末。当季未结束时从上季末起算。 */
export function completedQuarterEnds(asof: string, n = 4): string[] {
  const thisEnd = quarterEndFor(asof);
  let periodEnd = thisEnd;
  if (asof < thisEnd) periodEnd = prevQuarterEnd(thisEnd);
  const out: string[] = [];
  let cur = periodEnd;
  for (let i = 0; i < n; i++) {
    out.push(cur);
    cur = prevQuarterEnd(cur);
  }
  return out.reverse();
}

export function ytdToSingleQuarter(
  dates: string[],
  values: Array<number | null>,
): Array<number | null> {
  const idx = dates
    .map((d, i) => ({ d, v: values[i]!, i }))
    .filter((x) => x.v != null && Number.isFinite(x.v))
    .sort((a, b) => (a.d < b.d ? -1 : 1));
  const out = values.map(() => null as number | null);
  let prevYear: number | null = null;
  let prevVal = 0;
  for (const { d, v, i } of idx) {
    const year = Number(d.slice(0, 4));
    const month = Number(d.slice(5, 7));
    let q: number;
    if (month === 3) q = v;
    else if (prevYear === year) q = v - prevVal;
    else q = v;
    out[i] = q;
    prevYear = year;
    prevVal = v;
  }
  return out;
}

function isHkFundamentals(rows: FundamentalRow[]): boolean {
  return rows.some((r) => r.market === 'hk');
}

export function buildFundamentalPanelFromTables(
  profit: Array<{
    REPORT_DATE: string;
    TOTAL_OPERATE_INCOME: number | null;
    PARENT_NETPROFIT: number | null;
    DEDUCT_PARENT_NETPROFIT: number | null;
    BASIC_EPS?: number | null;
  }>,
  balance: Array<{
    REPORT_DATE: string;
    TOTAL_PARENT_EQUITY: number | null;
    SHARE_CAPITAL: number | null;
  }>,
  opts?: { market?: 'a' | 'hk' },
): FundamentalRow[] {
  const market = opts?.market ?? 'a';
  const bal = new Map(balance.map((b) => [b.REPORT_DATE, b]));
  const merged: FundamentalRow[] = [];
  for (const p of profit) {
    if (p.DEDUCT_PARENT_NETPROFIT == null) continue;
    const b = bal.get(p.REPORT_DATE);
    merged.push({
      REPORT_DATE: p.REPORT_DATE,
      TOTAL_OPERATE_INCOME: p.TOTAL_OPERATE_INCOME,
      PARENT_NETPROFIT: p.PARENT_NETPROFIT,
      DEDUCT_PARENT_NETPROFIT: p.DEDUCT_PARENT_NETPROFIT,
      BASIC_EPS: p.BASIC_EPS ?? null,
      TOTAL_PARENT_EQUITY: b?.TOTAL_PARENT_EQUITY ?? null,
      SHARE_CAPITAL: b?.SHARE_CAPITAL ?? null,
      revenue_q: null,
      parent_np_q: null,
      deduct_np_q: null,
      deduct_np_ttm: null,
      revenue_ttm: null,
      market,
    });
  }
  merged.sort((a, b) => (a.REPORT_DATE < b.REPORT_DATE ? -1 : 1));
  const dates = merged.map((r) => r.REPORT_DATE);
  const revQ = ytdToSingleQuarter(
    dates,
    merged.map((r) => r.TOTAL_OPERATE_INCOME),
  );
  const parentQ = ytdToSingleQuarter(
    dates,
    merged.map((r) => r.PARENT_NETPROFIT),
  );
  const deductQ = ytdToSingleQuarter(
    dates,
    merged.map((r) => r.DEDUCT_PARENT_NETPROFIT),
  );
  for (let i = 0; i < merged.length; i++) {
    merged[i]!.revenue_q = revQ[i]!;
    merged[i]!.parent_np_q = parentQ[i]!;
    merged[i]!.deduct_np_q = deductQ[i]!;
  }
  for (let i = 0; i < merged.length; i++) {
    let sum = 0;
    let ok = 0;
    for (let k = Math.max(0, i - 3); k <= i; k++) {
      const v = merged[k]!.deduct_np_q;
      if (v != null) {
        sum += v;
        ok++;
      }
    }
    merged[i]!.deduct_np_ttm = ok === 4 ? sum : null;
    let rsum = 0;
    let rok = 0;
    for (let k = Math.max(0, i - 3); k <= i; k++) {
      const v = merged[k]!.revenue_q;
      if (v != null) {
        rsum += v;
        rok++;
      }
    }
    merged[i]!.revenue_ttm = rok === 4 ? rsum : null;
  }

  if (market === 'hk') {
    for (const row of merged) {
      const eps = row.BASIC_EPS;
      const profitYtd = row.PARENT_NETPROFIT;
      if (eps != null && eps !== 0 && profitYtd != null) {
        const implied = profitYtd / eps;
        if (row.SHARE_CAPITAL == null || !(row.SHARE_CAPITAL > 0)) {
          row.SHARE_CAPITAL = implied;
        }
      }
      row.market = 'hk';
    }
  }
  return merged;
}

export function fourQuarterDividendPerShare(dividends: DividendRow[], asof: string): number {
  if (!dividends.length) return 0;
  const ends = new Set(completedQuarterEnds(asof, 4));
  let sum = 0;
  for (const d of dividends) {
    if (!ends.has(d.report_date)) continue;
    if (!d.ex_date || d.ex_date > asof) continue;
    if (!(d.cash_per_share > 0)) continue;
    sum += d.cash_per_share;
  }
  return sum;
}

function monthEndCloseOnOrBefore(
  daily: DailyBar[],
  day: string,
): { date: string; close: number } | null {
  let hit: DailyBar | null = null;
  for (const b of daily) {
    if (b.date <= day) hit = b;
    else break;
  }
  return hit ? { date: hit.date, close: hit.close } : null;
}

function matchFundamental(fundamentals: FundamentalRow[], reportQEnd: string): FundamentalRow | null {
  const hits = fundamentals.filter((r) => quarterEndFor(r.REPORT_DATE) === reportQEnd);
  if (!hits.length) return null;
  return hits[hits.length - 1]!;
}

export function buildValuationSeries(
  fundamentals: FundamentalRow[],
  daily: DailyBar[],
  dividends: DividendRow[],
  opts?: { fx?: FxRow[] },
): ValuationPoint[] {
  const f = fundamentals.filter(
    (r) =>
      r.deduct_np_q != null &&
      r.SHARE_CAPITAL != null &&
      r.SHARE_CAPITAL > 0 &&
      r.TOTAL_PARENT_EQUITY != null &&
      r.REPORT_DATE,
  );
  if (!f.length || !daily.length) return [];
  const hk = isHkFundamentals(fundamentals) || isHkFundamentals(f);
  const fx = hk ? opts?.fx ?? [] : [];
  const sortedDaily = [...daily].sort((a, b) => (a.date < b.date ? -1 : 1));
  const lastDaily = sortedDaily[sortedDaily.length - 1]!;
  const firstReport = f[0]!.REPORT_DATE;
  const startObs = addQuartersEnd(quarterEndFor(firstReport), 1);
  const endObs = quarterEndFor(lastDaily.date);
  if (startObs > endObs) return [];

  const qEnds: string[] = [];
  let cur = startObs;
  while (cur <= endObs) {
    qEnds.push(cur);
    cur = addQuartersEnd(cur, 1);
  }

  const sortedF = [...f].sort((a, b) => (a.REPORT_DATE < b.REPORT_DATE ? -1 : 1));
  const rows: ValuationPoint[] = [];
  for (const qEnd of qEnds) {
    const incomplete = qEnd > lastDaily.date;
    let r = matchFundamental(f, prevQuarterEnd(qEnd));
    if (!r && hk && incomplete) {
      // 港股上一自然季尚未披露时，当前未完成季用已披露的最近一期。
      r = sortedF[sortedF.length - 1]!;
    }
    if (!r) continue;
    let priceDate: string;
    let price: number;
    if (incomplete) {
      priceDate = lastDaily.date;
      price = lastDaily.close;
    } else {
      const anchor = monthEndCloseOnOrBefore(sortedDaily, qEnd);
      if (!anchor) continue;
      priceDate = anchor.date;
      price = anchor.close;
    }
    const shares = r.SHARE_CAPITAL!;
    const deductQ = r.deduct_np_q!;
    const equity = r.TOTAL_PARENT_EQUITY!;
    if (!(shares > 0)) continue;

    let fxRate: number | null = null;
    let priceForPe = price;
    if (hk) {
      fxRate = fxOnOrBefore(fx, priceDate);
      if (fxRate == null || !(fxRate > 0)) continue;
      priceForPe = price * fxRate;
    }

    const pe = deductQ > 0 ? priceForPe / ((deductQ * 4) / shares) : null;
    const pb = equity > 0 ? priceForPe / (equity / shares) : null;
    const dps = hk ? 0 : fourQuarterDividendPerShare(dividends, priceDate);
    rows.push({
      quarter_end: qEnd,
      anchor_date: priceDate,
      price,
      incomplete_quarter: incomplete,
      prev_report_date: r.REPORT_DATE,
      pe,
      pe_ttm_deduct: pe,
      pb,
      div_yield_pct: hk ? null : price > 0 ? (dps / price) * 100 : null,
      deduct_np_q: deductQ,
      revenue_q: r.revenue_q,
      SHARE_CAPITAL: shares,
      TOTAL_PARENT_EQUITY: equity,
      fx_cny_per_hkd: fxRate,
      price_cny: hk ? priceForPe : null,
    });
  }
  return rows;
}

export function currentSnapshot(
  fundamentals: FundamentalRow[],
  daily: DailyBar[],
  dividends: DividendRow[],
  opts?: { fx?: FxRow[] },
): Snapshot {
  const series = buildValuationSeries(fundamentals, daily, dividends, opts);
  const last = [...daily].sort((a, b) => (a.date < b.date ? -1 : 1)).at(-1)!;
  const hk = isHkFundamentals(fundamentals);
  if (!series.length) {
    return {
      asof: last.date,
      price: last.close,
      pe: null,
      pe_ttm_deduct: null,
      pb: null,
      div_yield_pct: null,
      report_date: null,
      market: hk ? 'hk' : 'a',
    };
  }
  const row = series[series.length - 1]!;
  return {
    asof: last.date,
    price: last.close,
    pe: row.pe,
    pe_ttm_deduct: row.pe,
    pb: row.pb,
    div_yield_pct: row.div_yield_pct,
    report_date: row.prev_report_date,
    market: hk ? 'hk' : 'a',
    fx_cny_per_hkd: hk ? row.fx_cny_per_hkd ?? null : null,
    price_cny: hk ? row.price_cny ?? null : null,
  };
}

export function percentile(series: Array<number | null | undefined>, value: number | null): number | null {
  const s = series.filter((x): x is number => x != null && Number.isFinite(x));
  if (!s.length || value == null || !Number.isFinite(value)) return null;
  const le = s.filter((x) => x <= value).length;
  return (le / s.length) * 100;
}

/** 官方常量：头部 ETF（etf_share.py）— 勿改 */
export const HEAD_RATIO = 0.02;
export const HEAD_LIMIT = 8;
