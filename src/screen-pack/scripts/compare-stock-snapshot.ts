/**
 * 录屏页数据层对照（不渲染 plotly HTML）：
 * 同一标的的 PE/PB/股息率快照与估值序列长度，Python analyze 口径 vs TS analysis。
 *   npx tsx src/screen-pack/scripts/compare-stock-snapshot.ts [代码...]
 */
import { spawnSync } from 'node:child_process';
import { findRepoRoot } from '../../shared/paths.js';
import { fetchDaily } from '../../stock-data/market.js';
import { readDividends, readQuarterlyBalance, readQuarterlyProfit } from '../../stock-data/em-cache.js';
import {
  buildFundamentalPanelFromTables,
  buildValuationSeries,
  currentSnapshot,
  percentile,
} from '../../stock-screener/analysis.js';

function nearly(a: number | null | undefined, b: number | null | undefined, eps = 1e-6): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  return Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
}

function pythonSnap(repoRoot: string, code: string): Record<string, unknown> {
  const repoPosix = repoRoot.replace(/\\/g, '/');
  const py = [
    'import json,sys',
    "sys.path.insert(0, r'" + repoPosix + "/tools/stock-screener/src')",
    'from data_path import ensure_stock_data_on_path',
    'ensure_stock_data_on_path()',
    'from analysis import build_fundamental_panel, build_valuation_series, current_snapshot, percentile',
    'from market import fetch_daily',
    'from fundamentals import fetch_dividends',
    'code="' + code + '"',
    'panel=build_fundamental_panel(code)',
    'daily=fetch_daily(code, start_date="2015-01-01", adjust="bfq")',
    'div=fetch_dividends(code)',
    'val=build_valuation_series(panel, daily, div)',
    'snap=current_snapshot(panel, daily, div)',
    'out={"panel":len(panel),"val":len(val),"pe":snap.get("pe_ttm_deduct"),"pb":snap.get("pb"),"div":snap.get("div_yield_pct"),"price":snap.get("price"),"asof":str(snap.get("asof"))}',
    'print(json.dumps(out,ensure_ascii=False,default=str))',
  ].join('\n');
  const opts = { encoding: 'utf-8' as const, cwd: repoRoot };
  let r = spawnSync(process.env.PYTHON || 'python', ['-c', py], opts);
  if (r.error && !process.env.PYTHON) r = spawnSync('python3', ['-c', py], opts);
  if (r.status !== 0) throw new Error(r.stderr || 'python failed');
  return JSON.parse(r.stdout);
}

async function tsSnap(code: string): Promise<Record<string, unknown>> {
  const [profit, balance, dividends, daily] = await Promise.all([
    readQuarterlyProfit(code),
    readQuarterlyBalance(code),
    readDividends(code),
    fetchDaily(code, { startDate: '2015-01-01', adjust: 'bfq' }),
  ]);
  const panel = buildFundamentalPanelFromTables(profit, balance);
  const val = buildValuationSeries(panel, daily, dividends);
  const snap = currentSnapshot(panel, daily, dividends);
  return {
    panel: panel.length,
    val: val.length,
    pe: snap.pe_ttm_deduct,
    pb: snap.pb,
    div: snap.div_yield_pct,
    price: snap.price,
    asof: snap.asof,
    pe_pct: percentile(
      val.map((v) => v.pe_ttm_deduct),
      snap.pe_ttm_deduct,
    ),
  };
}

async function main(): Promise<number> {
  const repo = findRepoRoot();
  const codes = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const list = codes.length ? codes : ['600519', '300750'];
  let failed = 0;
  for (const code of list) {
    const py = pythonSnap(repo, code);
    const ts = await tsSnap(code);
    const keys = ['panel', 'val', 'pe', 'pb', 'div', 'price'] as const;
    let ok = true;
    for (const k of keys) {
      const a = py[k] as number;
      const b = ts[k] as number;
      if (k === 'panel' || k === 'val') {
        if (a !== b) {
          console.error(`[${code}] ${k} py=${a} ts=${b}`);
          ok = false;
        }
      } else if (!nearly(a, b, 1e-4)) {
        console.error(`[${code}] ${k} py=${a} ts=${b}`);
        ok = false;
      }
    }
    console.log(
      ok
        ? `[${code}] OK snapshot panel=${ts.panel} val=${ts.val} pe=${ts.pe} pb=${ts.pb}`
        : `[${code}] FAIL`,
    );
    if (!ok) failed++;
  }
  if (failed) return 1;
  console.log('OK screen-pack 数据层快照对照通过（HTML/plotly 仍走 Python）');
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
