import type { DailyBar, XdxrEvent } from './types.js';

function eventFactors(bfq: DailyBar[], xdxr: XdxrEvent[]): Array<{ date: string; factor: number }> {
  if (!xdxr.length) return [];
  const priced = [...bfq].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const factors: Array<{ date: string; factor: number }> = [];
  for (const row of xdxr) {
    const dt = row.date;
    let pc: number | null = null;
    for (let i = priced.length - 1; i >= 0; i--) {
      if (priced[i]!.date < dt) {
        pc = priced[i]!.close;
        break;
      }
    }
    if (pc == null || pc <= 0) continue;
    const fh = row.fenhong || 0;
    const pg = row.peigu || 0;
    const pj = row.peigujia || 0;
    const sg = row.songzhuangu || 0;
    const ref = (pc * 10.0 - fh + pg * pj) / (10.0 + pg + sg);
    factors.push({ date: dt, factor: ref / pc });
  }
  return factors;
}

/** how: qfq | hfq | bfq/none。volume/amount 原样保留。 */
export function applyAdjust(bfq: DailyBar[], xdxr: XdxrEvent[], how: string = 'qfq'): DailyBar[] {
  const mode = (how || 'none').toLowerCase();
  const out = bfq.map((b) => ({ ...b }));
  if (mode === 'none' || mode === 'bfq' || mode === '1' || mode === '') return out;

  const factors = eventFactors(out, xdxr);
  if (!factors.length) return out;

  const mult = out.map(() => 1.0);
  const dates = out.map((b) => b.date);

  if (mode === 'qfq' || mode === '2' || mode === 'forward') {
    for (const { date, factor } of factors) {
      for (let i = 0; i < dates.length; i++) {
        if (dates[i]! < date) mult[i]! *= factor;
      }
    }
  } else if (mode === 'hfq' || mode === '3' || mode === 'backward') {
    for (const { date, factor } of factors) {
      if (factor === 0) continue;
      for (let i = 0; i < dates.length; i++) {
        if (dates[i]! >= date) mult[i]! *= 1.0 / factor;
      }
    }
  } else {
    throw new Error(`未知复权方式: ${how}`);
  }

  for (let i = 0; i < out.length; i++) {
    const m = mult[i]!;
    out[i] = {
      ...out[i]!,
      open: out[i]!.open * m,
      high: out[i]!.high * m,
      low: out[i]!.low * m,
      close: out[i]!.close * m,
    };
  }
  return out;
}
