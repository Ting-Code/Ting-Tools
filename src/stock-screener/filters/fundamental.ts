/** Fundamental filters（对齐 filters/fundamental.py）。 */
import { register } from '../registry.js';
import { readQuarterlyProfit, type ProfitRow } from '../../stock-data/em-cache.js';

const profitCache = new Map<string, ProfitRow[] | null>();

export async function ensureProfit(code: string): Promise<ProfitRow[] | null> {
  if (profitCache.has(code)) return profitCache.get(code)!;
  try {
    const rows = await readQuarterlyProfit(code);
    profitCache.set(code, rows);
    return rows;
  } catch {
    profitCache.set(code, null);
    return null;
  }
}

register('profitable', (row, params) => {
  const code = String(row.code || '');
  if (code.length < 6) return false;
  const field = String(params.field || 'parent').toLowerCase();
  const col = field === 'deduct' || field === '扣非' ? 'DEDUCT_PARENT_NETPROFIT' : 'PARENT_NETPROFIT';
  const cached = profitCache.get(code);
  if (!cached || !cached.length) return false;
  const last = cached[cached.length - 1] as Record<string, unknown>;
  const val = last?.[col];
  const n = Number(val);
  return Number.isFinite(n) && n > 0;
});

export function clearProfitCache(): void {
  profitCache.clear();
}
