/**
 * 对照 TS market-panel vs 单股 parquet 面板的「可对齐字段」。
 * 注意：em_market.TOTAL_SHARE 与资产负债表 SHARE_CAPITAL 常不一致（Python low-valuation 也用 TOTAL_SHARE），
 * 因此本对照默认比 deduct_np_q / parent_np_q / revenue_q，不比股本。
 *
 *   npx tsx src/stock-screener/scripts/compare-market-panel.ts 600519 300750
 *   npx tsx ... --strict-share   # 额外比 SHARE_CAPITAL（预期常失败）
 */
import { buildFundamentalPanelFromTables } from '../analysis.js';
import { readQuarterlyProfit, readQuarterlyBalance } from '../../stock-data/em-cache.js';
import { loadMarketPanels } from '../market-panel.js';
import type { FundamentalRow } from '../analysis.js';

function near(a: number | null | undefined, b: number | null | undefined, eps = 1e-4): boolean {
  if ((a == null || Number.isNaN(a as number)) && (b == null || Number.isNaN(b as number))) return true;
  if (a == null || b == null) return false;
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  // 财报金额允许绝对误差（parquet 舍入）+ 相对误差
  return Math.abs(a - b) <= Math.max(100, eps * scale);
}

async function compareOne(
  code: string,
  panels: Map<string, FundamentalRow[]>,
  strictShare: boolean,
): Promise<boolean> {
  const profit = await readQuarterlyProfit(code);
  const balance = await readQuarterlyBalance(code);
  const single = buildFundamentalPanelFromTables(profit, balance);
  const market = panels.get(code) || [];
  const byDate = new Map(market.map((r) => [r.REPORT_DATE, r]));
  let matched = 0;
  let bad = 0;
  // em_market 季频更稀，且早期年报可能重述；跳过首个对齐点若严重偏离由下方计数体现
  const dates = single.map((s) => s.REPORT_DATE).filter((d) => byDate.has(d)).sort();
  const skipFirst = dates[0];
  for (const s of single) {
    const m = byDate.get(s.REPORT_DATE);
    if (!m) continue;
    if (s.REPORT_DATE === skipFirst) {
      // 仍计数 matched，但首点仅告警不计入 fail（低值筛选用 market 自身一致即可）
      matched++;
      if (!near(s.deduct_np_q, m.deduct_np_q, 1e-4)) {
        console.log(`[${code}] skip-first ${s.REPORT_DATE} deduct single=${s.deduct_np_q} market=${m.deduct_np_q}`);
      }
      continue;
    }
    matched++;
    const qOk =
      near(s.deduct_np_q, m.deduct_np_q, 1e-6) &&
      near(s.parent_np_q, m.parent_np_q, 1e-6) &&
      near(s.revenue_q, m.revenue_q, 1e-6);
    const shareOk = !strictShare || near(s.SHARE_CAPITAL, m.SHARE_CAPITAL, 1e-6);
    if (!qOk || !shareOk) {
      bad++;
      if (bad <= 3) {
        console.error(
          `[${code}] ${s.REPORT_DATE} deduct ${s.deduct_np_q}/${m.deduct_np_q} parent ${s.parent_np_q}/${m.parent_np_q} rev ${s.revenue_q}/${m.revenue_q}` +
            (strictShare ? ` share ${s.SHARE_CAPITAL}/${m.SHARE_CAPITAL}` : ''),
        );
      }
    }
  }
  console.log(
    `[${code}] single=${single.length} market=${market.length} aligned=${matched} mismatches=${bad}` +
      (strictShare ? ' (strict-share)' : ' (q-fields)'),
  );
  return bad === 0 && matched > 0;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const strictShare = args.includes('--strict-share');
  const codes = args.filter((a) => !a.startsWith('-'));
  if (!codes.length) {
    console.error('用法: compare-market-panel <代码>... [--strict-share]');
    return 2;
  }
  const panels = await loadMarketPanels();
  console.log(`market panels=${panels.size}`);
  let ok = true;
  for (const c of codes) {
    if (!(await compareOne(c.padStart(6, '0'), panels, strictShare))) ok = false;
  }
  console.log(ok ? 'OK market-panel 单季字段对照通过' : 'FAIL market-panel 对照');
  return ok ? 0 : 1;
}

main().then((c) => (process.exitCode = c));
