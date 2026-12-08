/** 对齐 market.resample_ohlcv：D / W-FRI / ME / QE */
import type { DailyBar } from './types.js';

export type ResamplePeriod = 'D' | 'W' | 'M' | 'Q';

function utcDay(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`);
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** 该日所在周的周五（ISO 周，UTC）。 */
function weekFriday(d: Date): string {
  const day = d.getUTCDay(); // 0 Sun .. 5 Fri
  const add = day === 0 ? -2 : 5 - day;
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + add);
  return iso(x);
}

function monthEnd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  return iso(new Date(Date.UTC(y, m + 1, 0)));
}

function quarterEnd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const qm = m <= 2 ? 2 : m <= 5 ? 5 : m <= 8 ? 8 : 11;
  const day = qm === 2 || qm === 11 ? 31 : 30;
  return iso(new Date(Date.UTC(y, qm, day)));
}

function bucketKey(dateIso: string, period: ResamplePeriod): string {
  const d = utcDay(dateIso);
  if (period === 'D') return dateIso.slice(0, 10);
  if (period === 'W') return weekFriday(d);
  if (period === 'M') return monthEnd(d);
  return quarterEnd(d);
}

export function resampleOhlcv(daily: DailyBar[], period: ResamplePeriod): DailyBar[] {
  if (period === 'D') return daily.map((b) => ({ ...b }));
  const map = new Map<string, DailyBar[]>();
  for (const b of daily) {
    const k = bucketKey(b.date, period);
    const arr = map.get(k) || [];
    arr.push(b);
    map.set(k, arr);
  }
  const keys = [...map.keys()].sort();
  const out: DailyBar[] = [];
  for (const k of keys) {
    const bars = map.get(k)!;
    bars.sort((a, b) => (a.date < b.date ? -1 : 1));
    const first = bars[0]!;
    const last = bars[bars.length - 1]!;
    let high = -Infinity;
    let low = Infinity;
    let volume = 0;
    let amount = 0;
    for (const b of bars) {
      if (b.high > high) high = b.high;
      if (b.low < low) low = b.low;
      volume += b.volume ?? 0;
      amount += (b as { amount?: number }).amount ?? 0;
    }
    out.push({
      date: k,
      open: first.open,
      high,
      low,
      close: last.close,
      volume,
      amount,
    } as DailyBar);
  }
  return out.filter((b) => Number.isFinite(b.open) && Number.isFinite(b.close));
}
