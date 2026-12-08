/**
 * 对照 indicators.enrich_row / kdj（纯本地通达信日线）。
 *   npx tsx src/stock-screener/scripts/compare-indicators.ts [代码...]
 */
import { spawnSync } from 'node:child_process';
import { fetchTdxDaily } from '../../stock-data/tdx-day.js';
import { findRepoRoot } from '../../shared/paths.js';
import { enrichRow, kdj } from '../indicators.js';

function nearly(a: unknown, b: unknown, eps = 1e-9): boolean {
  if (a == null && b == null) return true;
  if (typeof a === 'string' && typeof b === 'string') return a === b;
  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isNaN(a) && Number.isNaN(b)) return true;
    return Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
  }
  return a === b;
}

function pythonGold(repoRoot: string, code: string, start: string, end: string): Record<string, unknown> {
  const repoPosix = repoRoot.replace(/\\/g, '/');
  const py = [
    'import json,sys',
    "sys.path.insert(0, r'" + repoPosix + "/tools/stock-screener/src')",
    'from data_path import ensure_stock_data_on_path',
    'ensure_stock_data_on_path()',
    'from market import fetch_daily',
    'from indicators import enrich_row, kdj',
    'df=fetch_daily("' + code + '", start_date="' + start + '", end_date="' + end + '", adjust="bfq")',
    'row=enrich_row(df)',
    'kd=kdj(df["high"], df["low"], df["close"])',
    'out={"row":row,"k":float(kd["k"].iloc[-1]),"d":float(kd["d"].iloc[-1]),"j":float(kd["j"].iloc[-1])}',
    'print(json.dumps(out,ensure_ascii=False,default=str))',
  ].join('\n');
  const opts = { encoding: 'utf-8' as const, cwd: repoRoot };
  let r = spawnSync(process.env.PYTHON || 'python', ['-c', py], opts);
  if (r.error && !process.env.PYTHON) r = spawnSync('python3', ['-c', py], opts);
  if (r.status !== 0) throw new Error(r.stderr || r.stdout || 'python failed');
  return JSON.parse(r.stdout);
}

function main(): number {
  const repo = findRepoRoot();
  const codes = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const list = codes.length ? codes : ['600519', '300750'];
  const start = '2024-01-01';
  const end = '2024-12-31';
  let failed = 0;
  for (const code of list) {
    const bars = fetchTdxDaily(code, { startDate: start, endDate: end });
    const tsRow = enrichRow(bars);
    const kd = kdj(
      bars.map((b) => b.high),
      bars.map((b) => b.low),
      bars.map((b) => b.close),
    );
    const py = pythonGold(repo, code, start, end);
    const pyRow = py.row as Record<string, unknown>;
    const keys = Object.keys(tsRow);
    let ok = true;
    for (const k of keys) {
      if (!nearly(tsRow[k], pyRow[k], 1e-9)) {
        console.error(`[${code}] ${k} py=${pyRow[k]} ts=${tsRow[k]}`);
        ok = false;
      }
    }
    const i = kd.k.length - 1;
    if (!nearly(kd.k[i], py.k, 1e-9) || !nearly(kd.d[i], py.d, 1e-9) || !nearly(kd.j[i], py.j, 1e-9)) {
      console.error(`[${code}] kdj py=${py.k},${py.d},${py.j} ts=${kd.k[i]},${kd.d[i]},${kd.j[i]}`);
      ok = false;
    }
    console.log(ok ? `[${code}] OK enrich_row/kdj` : `[${code}] FAIL`);
    if (!ok) failed++;
  }
  if (failed) {
    console.error('FAIL indicators 对照');
    return 1;
  }
  console.log('OK indicators 对照通过');
  return 0;
}

process.exitCode = main();
