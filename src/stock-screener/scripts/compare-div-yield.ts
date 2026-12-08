/**
 * 全 A 股息率对照（只读本地通达信 + 东财 by_period 缓存，不打外网，不写仓库 cache）。
 *   npx tsx src/stock-screener/scripts/compare-div-yield.ts
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { buildDivYieldTable, divYieldCsv } from '../div-yield.js';
import { findRepoRoot } from '../../shared/paths.js';

function pythonCsv(repoRoot: string): string {
  const repoPosix = repoRoot.replace(/\\/g, '/');
  const py = [
    'import sys',
    'from pathlib import Path',
    "sys.path.insert(0, r'" + repoPosix + "/tools/stock-screener/src')",
    'from data_path import ensure_stock_data_on_path',
    'ensure_stock_data_on_path()',
    'import pandas as pd',
    'from analysis import a_share_dividend_yield, completed_quarter_ends',
    'from codes import load_security_names',
    'from fundamentals import fetch_period_cash_dividends',
    'from market import fetch_a_share_last_close',
    'prices = fetch_a_share_last_close()',
    'asof = pd.Timestamp(prices["asof"].mode().iloc[0])',
    'frames = []; names = {}',
    'for q in completed_quarter_ends(asof, 4):',
    '    part = fetch_period_cash_dividends(q.strftime("%Y%m%d"))',
    '    if part.empty: continue',
    '    frames.append(part)',
    '    for code, name in zip(part["code"], part["name"]):',
    '        if name and code not in names: names[code] = str(name)',
    'dividends = pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=["code","name","report_date","cash_per_share","ex_date","status"])',
    'table = a_share_dividend_yield(prices, dividends)',
    'local_names = load_security_names()',
    'table.insert(1, "name", table["code"].map(lambda code: local_names.get(code) or names.get(code) or ""))',
    'sys.stdout.reconfigure(encoding="utf-8")',
    'sys.stdout.write(table.to_csv(index=False, float_format="%.6f", lineterminator="\\n"))',
  ].join('\n');
  const opts = { encoding: 'utf-8' as const, cwd: repoRoot, maxBuffer: 64 * 1024 * 1024 };
  let r = spawnSync(process.env.PYTHON || 'python', ['-c', py], opts);
  if (r.error && !process.env.PYTHON) r = spawnSync('python3', ['-c', py], opts);
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error('python failed');
  }
  return r.stdout;
}

async function main(): Promise<number> {
  const repoRoot = findRepoRoot();
  const py = pythonCsv(repoRoot).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const { rows, keys, asof } = await buildDivYieldTable();
  const ts = divYieldCsv(rows, keys).replace(/^\uFEFF/, '');
  console.log(`行情日 ${asof}  TS 行数 ${rows.length}  报告期 ${keys.join(',')}`);
  if (py === ts) {
    console.log('OK 全 A 股息率 对照通过（逐行一致）');
    return 0;
  }
  const pl = py.split('\n');
  const tl = ts.split('\n');
  let diffs = 0;
  for (let i = 0; i < Math.max(pl.length, tl.length); i++) {
    if (pl[i] !== tl[i]) {
      diffs++;
      if (diffs <= 8) {
        console.log(`行 ${i} py=${pl[i]}`);
        console.log(`行 ${i} ts=${tl[i]}`);
      }
    }
  }
  console.error(`FAIL 全 A 股息率 不一致：${diffs} 行`);
  return 1;
}

const self = path.resolve(new URL(import.meta.url).pathname);
void self;
main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
