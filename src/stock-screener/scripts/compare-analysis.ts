/**
 * 对照官方 PE/PB/股息率：Python analysis.py vs TypeScript。
 *
 *   npm run compare:analysis
 *   npx tsx src/stock-screener/scripts/compare-analysis.ts 600519 300750
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepoRoot } from '../../shared/paths.js';
import { fetchTdxDaily } from '../../stock-data/tdx-day.js';
import {
  readQuarterlyProfit,
  readQuarterlyBalance,
  readDividends,
} from '../../stock-data/em-cache.js';
import {
  buildFundamentalPanelFromTables,
  buildValuationSeries,
  currentSnapshot,
  percentile,
} from '../analysis.js';

const DEFAULT_CODES = ['600519', '300750'];
const EPS = 1e-7;
const PCT_EPS = 1e-6;

function nearly(a: number | null | undefined, b: number | null | undefined, eps = EPS): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  const d = Math.abs(a - b);
  if (d <= eps) return true;
  return d / Math.max(1, Math.abs(a), Math.abs(b)) <= eps;
}

function pythonGold(repoRoot: string, codes: string[]) {
  const repoPosix = repoRoot.replace(/\\/g, '/');
  const codesJson = JSON.stringify(codes);
  const py = [
    'import json, sys',
    'from pathlib import Path',
    "sys.path.insert(0, str(Path(r'" + repoPosix + "') / 'tools' / 'stock-data' / 'src'))",
    "sys.path.insert(0, str(Path(r'" + repoPosix + "') / 'tools' / 'stock-screener' / 'src'))",
    'from analysis import build_fundamental_panel, build_valuation_series, current_snapshot, percentile',
    'from market import fetch_daily',
    'from fundamentals import fetch_dividends',
    'codes = ' + codesJson,
    'out = {}',
    'for code in codes:',
    '    panel = build_fundamental_panel(code)',
    "    daily = fetch_daily(code, adjust='bfq')",
    '    div = fetch_dividends(code)',
    '    val = build_valuation_series(panel, daily, div)',
    '    snap = current_snapshot(panel, daily, div)',
    "    pe_pct = percentile(val['pe'], snap.get('pe'))",
    "    pb_pct = percentile(val['pb'], snap.get('pb'))",
    '    out[code] = {',
    "        'panel_rows': int(len(panel)),",
    "        'val_rows': int(len(val)),",
    "        'snap': {",
    "            'asof': snap['asof'].strftime('%Y-%m-%d'),",
    "            'price': float(snap['price']),",
    "            'pe': None if snap.get('pe') is None else float(snap['pe']),",
    "            'pb': None if snap.get('pb') is None else float(snap['pb']),",
    "            'div_yield_pct': None if snap.get('div_yield_pct') is None else float(snap['div_yield_pct']),",
    "            'report_date': None if snap.get('report_date') is None else snap['report_date'].strftime('%Y-%m-%d'),",
    '        },',
    "        'pe_pct': None if pe_pct is None else float(pe_pct),",
    "        'pb_pct': None if pb_pct is None else float(pb_pct),",
    "        'tail': [",
    '            {',
    "                'quarter_end': r.quarter_end.strftime('%Y-%m-%d'),",
    "                'anchor_date': r.anchor_date.strftime('%Y-%m-%d'),",
    "                'price': float(r.price),",
    "                'pe': None if r.pe is None or (isinstance(r.pe, float) and r.pe != r.pe) else float(r.pe),",
    "                'pb': None if r.pb is None or (isinstance(r.pb, float) and r.pb != r.pb) else float(r.pb),",
    "                'div_yield_pct': None if r.div_yield_pct is None or (isinstance(r.div_yield_pct, float) and r.div_yield_pct != r.div_yield_pct) else float(r.div_yield_pct),",
    '            }',
    '            for r in val.tail(3).itertuples()',
    '        ],',
    '    }',
    'print(json.dumps(out, ensure_ascii=False))',
  ].join('\n');
  const r = spawnSync('python', ['-c', py], {
    encoding: 'utf-8',
    maxBuffer: 32 * 1024 * 1024,
    cwd: repoRoot,
  });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error('Python 导出失败 exit=' + String(r.status));
  }
  return JSON.parse(r.stdout);
}

async function main(): Promise<number> {
  const codes = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const list = codes.length ? codes : DEFAULT_CODES;
  const repoRoot = findRepoRoot();
  console.log('repo=' + repoRoot);
  console.log('codes=' + list.join(','));
  const gold = pythonGold(repoRoot, list);
  let failed = 0;

  for (const code of list) {
    const profit = await readQuarterlyProfit(code);
    const balance = await readQuarterlyBalance(code);
    const dividends = await readDividends(code);
    const panel = buildFundamentalPanelFromTables(profit, balance);
    const daily = fetchTdxDaily(code, { startDate: "2015-01-01" });
    const val = buildValuationSeries(panel, daily, dividends);
    const snap = currentSnapshot(panel, daily, dividends);
    const pePct = percentile(
      val.map((r) => r.pe),
      snap.pe,
    );
    const pbPct = percentile(
      val.map((r) => r.pb),
      snap.pb,
    );
    const g = gold[code];
    const diffs: string[] = [];
    if (panel.length !== g.panel_rows) diffs.push('panel_rows py=' + g.panel_rows + ' ts=' + panel.length);
    if (val.length !== g.val_rows) diffs.push('val_rows py=' + g.val_rows + ' ts=' + val.length);
    if (snap.asof !== g.snap.asof) diffs.push('asof py=' + g.snap.asof + ' ts=' + snap.asof);
    if (!nearly(snap.price, g.snap.price)) diffs.push('price py=' + g.snap.price + ' ts=' + snap.price);
    if (!nearly(snap.pe, g.snap.pe)) diffs.push('pe py=' + g.snap.pe + ' ts=' + snap.pe);
    if (!nearly(snap.pb, g.snap.pb)) diffs.push('pb py=' + g.snap.pb + ' ts=' + snap.pb);
    if (!nearly(snap.div_yield_pct, g.snap.div_yield_pct)) {
      diffs.push('div_yield_pct py=' + g.snap.div_yield_pct + ' ts=' + snap.div_yield_pct);
    }
    if (!nearly(pePct, g.pe_pct, PCT_EPS)) diffs.push('pe_pct py=' + g.pe_pct + ' ts=' + pePct);
    if (!nearly(pbPct, g.pb_pct, PCT_EPS)) diffs.push('pb_pct py=' + g.pb_pct + ' ts=' + pbPct);

    const tail = val.slice(-3);
    for (let i = 0; i < Math.min(tail.length, g.tail.length); i++) {
      const t = tail[i]!;
      const p = g.tail[i]!;
      if (t.quarter_end !== p.quarter_end) diffs.push('tail[' + i + '].quarter_end py=' + p.quarter_end + ' ts=' + t.quarter_end);
      if (t.anchor_date !== p.anchor_date) diffs.push('tail[' + i + '].anchor_date py=' + p.anchor_date + ' ts=' + t.anchor_date);
      if (!nearly(t.price, p.price)) diffs.push('tail[' + i + '].price py=' + p.price + ' ts=' + t.price);
      if (!nearly(t.pe, p.pe)) diffs.push('tail[' + i + '].pe py=' + p.pe + ' ts=' + t.pe);
      if (!nearly(t.pb, p.pb)) diffs.push('tail[' + i + '].pb py=' + p.pb + ' ts=' + t.pb);
      if (!nearly(t.div_yield_pct, p.div_yield_pct)) {
        diffs.push('tail[' + i + '].div_yield_pct py=' + p.div_yield_pct + ' ts=' + t.div_yield_pct);
      }
    }

    if (diffs.length) {
      failed++;
      console.error('[' + code + '] FAIL ' + diffs.length + ' diffs:');
      for (const d of diffs.slice(0, 20)) console.error('  ' + d);
    } else {
      console.log(
        '[' +
          code +
          '] OK panel=' +
          panel.length +
          ' val=' +
          val.length +
          ' pe=' +
          (snap.pe?.toFixed(4) ?? 'null') +
          ' pb=' +
          (snap.pb?.toFixed(4) ?? 'null') +
          ' div=' +
          (snap.div_yield_pct?.toFixed(4) ?? 'null') +
          ' pe_pct=' +
          (pePct?.toFixed(2) ?? 'null'),
      );
    }
  }

  if (failed) {
    console.error('\n对照失败：' + failed + ' 只');
    return 1;
  }
  console.log('\n全部对照通过');
  return 0;
}

const self = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (self.toLowerCase() === invoked.toLowerCase()) {
  main().then((c) => {
    process.exitCode = c;
  });
}
