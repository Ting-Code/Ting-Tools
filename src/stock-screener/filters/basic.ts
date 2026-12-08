/** Built-in technical filters（对齐 filters/basic.py）。 */
import { register } from '../registry.js';

function num(row: Record<string, unknown>, key: string): number | null {
  const v = row[key];
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

register('min_amount', (row, params) => {
  const minYi = Number(params.min_yi ?? 1.0);
  const v = num(row, 'amount_yi');
  return v != null && v >= minYi;
});

register('price_change_nday', (row, params) => {
  const days = Number(params.days ?? 5);
  let key = days !== 1 ? `pct_chg_${days}d` : 'pct_chg_1d';
  let v = num(row, key);
  if (v == null && days === 5) v = num(row, 'pct_chg_5d');
  if (v == null) return false;
  const lo = params.min_pct;
  const hi = params.max_pct;
  if (lo != null && v < Number(lo)) return false;
  if (hi != null && v > Number(hi)) return false;
  return true;
});

register('above_ma', (row, params) => {
  const window = Number(params.ma ?? 20);
  const maV = num(row, `ma${window}`);
  const close = num(row, 'close');
  if (maV == null || close == null) return false;
  return close >= maV;
});

register('ma_stack', (row, params) => {
  const s = Number(params.short ?? 5);
  const m = Number(params.mid ?? 10);
  const l = Number(params.long ?? 20);
  const a = num(row, `ma${s}`);
  const b = num(row, `ma${m}`);
  const c = num(row, `ma${l}`);
  if (a == null || b == null || c == null) return false;
  return a >= b && b >= c;
});

register('volume_expand', (row, params) => {
  const lookback = Number(params.lookback ?? 5);
  const minRatio = Number(params.min_ratio ?? 1.2);
  const vol = num(row, 'volume');
  const avgKey = lookback === 5 ? 'vol_ma5' : `vol_ma${lookback}`;
  const avg = num(row, avgKey);
  if (vol == null || avg == null || avg <= 0) return false;
  return vol / avg >= minRatio;
});
