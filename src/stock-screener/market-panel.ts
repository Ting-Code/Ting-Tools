/** 用 em_market 缓存拼官方基本面面板（对齐 market_panel.py / screen_low_valuation._panel_from_market）。 */
import type { FundamentalRow } from './analysis.js';
import { ytdToSingleQuarter } from './analysis.js';
import { loadMarketMainRange, type MarketMainRow } from '../stock-data/em-market.js';

function rollingSum4(vals: Array<number | null>): Array<number | null> {
  const out: Array<number | null> = vals.map(() => null);
  for (let i = 0; i < vals.length; i++) {
    if (i < 3) continue;
    const window = vals.slice(i - 3, i + 1);
    if (window.some((v) => v == null || !Number.isFinite(v as number))) continue;
    out[i] = window.reduce((a, b) => a! + (b as number), 0);
  }
  return out;
}

export function panelFromMarket(rows: MarketMainRow[]): FundamentalRow[] {
  const sorted = [...rows].sort((a, b) => (a.REPORT_DATE < b.REPORT_DATE ? -1 : 1));
  const byDate = new Map<string, MarketMainRow>();
  for (const r of sorted) byDate.set(r.REPORT_DATE, r);
  const uniq = [...byDate.values()].sort((a, b) => (a.REPORT_DATE < b.REPORT_DATE ? -1 : 1));

  const dates = uniq.map((r) => r.REPORT_DATE);
  const deduct = uniq.map((r) => r.KCFJCXSYJLR);
  const parent = uniq.map((r) => r.PARENTNETPROFIT);
  const income = uniq.map((r) => r.TOTALOPERATEREVE);
  const shares = uniq.map((r) => r.TOTAL_SHARE);
  const bps = uniq.map((r) => r.BPS);

  const keepIdx: number[] = [];
  for (let i = 0; i < uniq.length; i++) {
    if (deduct[i] != null && Number.isFinite(deduct[i]!)) keepIdx.push(i);
  }
  if (!keepIdx.length) return [];

  const dDates = keepIdx.map((i) => dates[i]!);
  const dDeduct = keepIdx.map((i) => deduct[i]!);
  const dParent = keepIdx.map((i) => parent[i] ?? null);
  const dIncome = keepIdx.map((i) => income[i] ?? null);
  const dShares = keepIdx.map((i) => shares[i] ?? null);
  const dBps = keepIdx.map((i) => bps[i] ?? null);

  const revenue_q = ytdToSingleQuarter(dDates, dIncome);
  const parent_np_q = ytdToSingleQuarter(dDates, dParent);
  const deduct_np_q = ytdToSingleQuarter(dDates, dDeduct);
  const deduct_np_ttm = rollingSum4(deduct_np_q);
  const revenue_ttm = rollingSum4(revenue_q);

  const out: FundamentalRow[] = [];
  for (let i = 0; i < dDates.length; i++) {
    const sc = dShares[i];
    const bp = dBps[i];
    const equity = sc != null && bp != null ? sc * bp : null;
    out.push({
      REPORT_DATE: dDates[i]!,
      TOTAL_OPERATE_INCOME: dIncome[i] ?? null,
      PARENT_NETPROFIT: dParent[i] ?? null,
      DEDUCT_PARENT_NETPROFIT: dDeduct[i] ?? null,
      TOTAL_PARENT_EQUITY: equity ?? null,
      SHARE_CAPITAL: sc ?? null,
      revenue_q: revenue_q[i] ?? null,
      parent_np_q: parent_np_q[i] ?? null,
      deduct_np_q: deduct_np_q[i] ?? null,
      deduct_np_ttm: deduct_np_ttm[i] ?? null,
      revenue_ttm: revenue_ttm[i] ?? null,
      market: 'a',
    });
  }
  return out;
}

export async function loadMarketPanels(
  start = '2014-12-31',
  end?: string,
): Promise<Map<string, FundamentalRow[]>> {
  const market = await loadMarketMainRange(start, end);
  const byCode = new Map<string, MarketMainRow[]>();
  for (const r of market) {
    const arr = byCode.get(r.SECURITY_CODE) || [];
    arr.push(r);
    byCode.set(r.SECURITY_CODE, arr);
  }
  const panels = new Map<string, FundamentalRow[]>();
  for (const [code, rows] of byCode) {
    panels.set(code, panelFromMarket(rows));
  }
  return panels;
}
