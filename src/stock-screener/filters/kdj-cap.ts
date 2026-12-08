/** KDJ + market-cap filters（对齐 filters/kdj_cap.py）。市值只读本地 em_spot 缓存，不打外网。 */
import { register } from '../registry.js';
import { loadMarketCapMap } from '../spot.js';

register('kdj_j_below', (row, params) => {
  const j = row.kdj_j;
  if (j == null) return false;
  try {
    return Number(j) < Number(params.max ?? 13);
  } catch {
    return false;
  }
});

register('market_cap', (row, params) => {
  const code = String(row.code || '').padStart(6, '0').slice(-6);
  const caps = loadMarketCapMap();
  const cap = caps.get(code);
  if (cap == null) return false;
  const yi = cap / 1e8;
  row.market_cap_yi = yi;
  const lo = params.min_yi;
  const hi = params.max_yi;
  if (lo != null && yi < Number(lo)) return false;
  if (hi != null && yi > Number(hi)) return false;
  return true;
});
