/** 技术指标（对齐 tools/stock-screener/src/indicators.py）。 */
import type { DailyBar } from '../stock-data/types.js';

export function ma(series: number[], window: number): number | null {
  if (series.length < window) return null;
  let s = 0;
  for (let i = series.length - window; i < series.length; i++) s += series[i]!;
  return s / window;
}

export function pctChange(series: number[], days: number): number | null {
  if (series.length < days + 1) return null;
  const a = series[series.length - 1]!;
  const b = series[series.length - 1 - days]!;
  if (b === 0) return null;
  return (a / b - 1.0) * 100.0;
}

export function avgVolume(series: number[], window: number): number | null {
  return ma(series, window);
}

/** 通达信 SMA(X,N,M)：Y = (M*X + (N-M)*Y')/N。 */
export function smaTdx(series: Array<number | null | undefined>, n: number, m: number): number[] {
  const out: number[] = [];
  let prev: number | null = null;
  for (const x of series) {
    if (x == null || Number.isNaN(x)) {
      out.push(Number.NaN);
      continue;
    }
    const xf = Number(x);
    if (prev == null || Number.isNaN(prev)) prev = xf;
    else prev = (m * xf + (n - m) * prev) / n;
    out.push(prev);
  }
  return out;
}

export function kdj(
  high: number[],
  low: number[],
  close: number[],
  n = 9,
  m1 = 3,
  m2 = 3,
): { k: number[]; d: number[]; j: number[]; rsv: number[] } {
  const rsv: number[] = [];
  for (let i = 0; i < close.length; i++) {
    if (i + 1 < n) {
      rsv.push(Number.NaN);
      continue;
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = i - n + 1; j <= i; j++) {
      lo = Math.min(lo, low[j]!);
      hi = Math.max(hi, high[j]!);
    }
    const denom = hi - lo;
    if (denom === 0) rsv.push(Number.NaN);
    else rsv.push(((close[i]! - lo) / denom) * 100.0);
  }
  const k = smaTdx(rsv, m1, 1);
  const d = smaTdx(k, m2, 1);
  const j = k.map((kv, i) => 3 * kv - 2 * d[i]!);
  return { k, d, j, rsv };
}

export type EnrichRow = Record<string, number | string | null>;

/** Compute common fields for one symbol's bar frame. */
export function enrichRow(bars: DailyBar[]): EnrichRow {
  if (!bars.length) return {};
  const close = bars.map((b) => b.close);
  const vol = bars.map((b) => b.volume);
  const high = bars.map((b) => b.high);
  const low = bars.map((b) => b.low);
  const last = bars[bars.length - 1]!;
  const out: EnrichRow = {
    close: last.close,
    open: last.open,
    high: last.high,
    low: last.low,
    volume: last.volume,
    amount: last.amount,
    amount_yi: last.amount / 1e8,
    date: last.date,
    pct_chg_1d: null,
    pct_chg_5d: null,
    ma5: ma(close, 5),
    ma10: ma(close, 10),
    ma20: ma(close, 20),
    ma60: ma(close, 60),
    vol_ma5: avgVolume(vol, 5),
    kdj_k: null,
    kdj_d: null,
    kdj_j: null,
  };
  if (bars.length >= 2) {
    const prev = bars[bars.length - 2]!.close;
    if (prev) out.pct_chg_1d = (out.close as number / prev - 1.0) * 100.0;
  }
  out.pct_chg_5d = pctChange(close, 5);
  if (bars.length >= 9) {
    const kd = kdj(high, low, close);
    const i = kd.k.length - 1;
    out.kdj_k = Number.isNaN(kd.k[i]!) ? null : kd.k[i]!;
    out.kdj_d = Number.isNaN(kd.d[i]!) ? null : kd.d[i]!;
    out.kdj_j = Number.isNaN(kd.j[i]!) ? null : kd.j[i]!;
  }
  return out;
}
