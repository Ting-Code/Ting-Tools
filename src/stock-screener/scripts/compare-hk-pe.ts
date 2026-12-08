/**
 * 港股 PE/PB：TypeScript vs Python analyze_symbol 对照（本地缓存，不打外网）。
 *   npx tsx src/stock-screener/scripts/compare-hk-pe.ts 00700
 *   npx tsx src/stock-screener/scripts/compare-hk-pe.ts 00700 --out D:\tmp\ting-hk-pe-compare
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findRepoRoot } from '../../shared/paths.js';
import { hkCode5, isHk, resolveCodeBasic } from '../../stock-data/codes.js';
import { fetchTdxDaily } from '../../stock-data/tdx-day.js';
import {
  readQuarterlyProfit,
  readQuarterlyBalance,
  readDividends,
  readFxHkdcnyc,
} from '../../stock-data/em-cache.js';
import {
  buildFundamentalPanelFromTables,
  buildValuationSeries,
  currentSnapshot,
} from '../analysis.js';

function almost(a: number | null | undefined, b: number | null | undefined, abs = 1e-4, rel = 1e-4): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  const d = Math.abs(a - b);
  return d <= abs || d <= rel * Math.max(Math.abs(a), Math.abs(b));
}

function parseArgs(argv: string[]) {
  const codes: string[] = [];
  let outDir = 'D:\\tmp\\ting-hk-pe-compare';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--out' && i + 1 < argv.length) {
      outDir = argv[++i]!;
      continue;
    }
    if (!a.startsWith('-')) codes.push(a);
  }
  if (!codes.length) codes.push('00700');
  return { codes, outDir };
}

function runPythonAnalyze(repoRoot: string, query: string, outDir: string): { folder: string; summary: any } {
  const repoPosix = repoRoot.replace(/\\/g, '/');
  const outPosix = outDir.replace(/\\/g, '/');
  const py = `
import json, sys
from pathlib import Path
sys.path.insert(0, r"${repoPosix}/tools/stock-screener/src")
sys.path.insert(0, r"${repoPosix}/tools/stock-screener/scripts")
from data_path import ensure_stock_data_on_path
ensure_stock_data_on_path()
from analyze_symbol import _analyze
from valuation_page import write_valuation_page
from codes import hk_code5, is_hk
code, name, series, summary = _analyze(${JSON.stringify(query)})
day = summary.get("asof") or "na"
folder_code = hk_code5(code) if is_hk(code) else str(code)
folder = Path(r"${outPosix}") / f"py_pe_{folder_code}_{day}"
write_valuation_page(name, folder_code, series, summary, folder)
print(json.dumps({"folder": str(folder), "summary": summary}, ensure_ascii=False, default=str))
`.trim();
  const r = spawnSync('python', ['-c', py], { encoding: 'utf-8', cwd: repoRoot });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error('python analyze failed');
  }
  const line = (r.stdout || '').trim().split(/\r?\n/).filter(Boolean).at(-1)!;
  return JSON.parse(line);
}

async function runTs(query: string, outDir: string, repoRoot: string) {
  const { code } = resolveCodeBasic(query);
  if (!isHk(code)) throw new Error(`期望港股代码，收到 ${query}`);
  const folderCode = hkCode5(code);
  const profit = await readQuarterlyProfit(code);
  const balance = await readQuarterlyBalance(code);
  const dividends = await readDividends(code);
  const fx = await readFxHkdcnyc(repoRoot);
  const panel = buildFundamentalPanelFromTables(profit, balance, { market: 'hk' });
  const daily = fetchTdxDaily(code, { startDate: '2013-01-01' });
  const series = buildValuationSeries(panel, daily, dividends, { fx });
  const snap = currentSnapshot(panel, daily, dividends, { fx });
  const folder = path.join(outDir, `ts_pe_${folderCode}_${snap.asof}`);
  fs.mkdirSync(folder, { recursive: true });
  const seriesPath = path.join(folder, 'series.csv');
  const header =
    'quarter_end,anchor_date,price,incomplete_quarter,prev_report_date,pe,pb,fx_cny_per_hkd,price_cny,SHARE_CAPITAL,TOTAL_PARENT_EQUITY,deduct_np_q\n';
  const body = series
    .map(
      (r) =>
        [
          r.quarter_end,
          r.anchor_date,
          r.price,
          r.incomplete_quarter,
          r.prev_report_date,
          r.pe,
          r.pb,
          r.fx_cny_per_hkd,
          r.price_cny,
          r.SHARE_CAPITAL,
          r.TOTAL_PARENT_EQUITY,
          r.deduct_np_q,
        ].join(','),
    )
    .join('\n');
  fs.writeFileSync(seriesPath, header + body + '\n', 'utf8');
  fs.writeFileSync(path.join(folder, 'snapshot.json'), JSON.stringify(snap, null, 2), 'utf8');
  return { folder, series, snap, folderCode };
}

function loadPySeries(folder: string): Array<Record<string, string>> {
  const p = path.join(folder, 'series.csv');
  if (!fs.existsSync(p)) return [];
  let text = fs.readFileSync(p, 'utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const cols = lines[0]!.split(',').map((c) => c.trim());
  return lines.slice(1).map((ln) => {
    const parts = ln.split(',');
    const row: Record<string, string> = {};
    cols.forEach((c, i) => {
      row[c] = parts[i] ?? '';
    });
    return row;
  });
}

async function main(): Promise<number> {
  const { codes, outDir } = parseArgs(process.argv.slice(2));
  const repoRoot = findRepoRoot();
  fs.mkdirSync(outDir, { recursive: true });
  let failed = 0;
  for (const q of codes) {
    console.log(`=== ${q} ===`);
    const ts = await runTs(q, outDir, repoRoot);
    const py = runPythonAnalyze(repoRoot, q, outDir);
    const pySeries = loadPySeries(py.folder);
    const byQ = new Map(pySeries.map((r) => [r.quarter_end?.slice(0, 10) || r.quarter_end, r]));
    let mism = 0;
    let compared = 0;
    for (const row of ts.series) {
      const pr = byQ.get(row.quarter_end);
      if (!pr) continue;
      compared++;
      const pPe = pr.pe === '' || pr.pe == null ? null : Number(pr.pe);
      const pPb = pr.pb === '' || pr.pb == null ? null : Number(pr.pb);
      if (!almost(row.pe, pPe, 0.02, 0.002) || !almost(row.pb, pPb, 0.02, 0.002)) {
        mism++;
        if (mism <= 5) {
          console.error(
            ` mismatch ${row.quarter_end}: ts pe=${row.pe} pb=${row.pb} | py pe=${pPe} pb=${pPb}`,
          );
        }
      }
    }
    const sPe = ts.snap.pe;
    const sPb = ts.snap.pb;
    const pPe = py.summary?.pe != null ? Number(py.summary.pe) : null;
    const pPb = py.summary?.pb != null ? Number(py.summary.pb) : null;
    const snapOk = almost(sPe, pPe, 0.05, 0.005) && almost(sPb, pPb, 0.05, 0.005);
    console.log(
      JSON.stringify({
        code: ts.folderCode,
        compared,
        mismatches: mism,
        ts_points: ts.series.length,
        py_points: pySeries.length,
        ts_snap: { pe: sPe, pb: sPb, asof: ts.snap.asof, fx: ts.snap.fx_cny_per_hkd },
        py_snap: { pe: pPe, pb: pPb, asof: py.summary?.asof, fx: py.summary?.fx_cny_per_hkd },
        snap_ok: snapOk,
        ts_folder: ts.folder,
        py_folder: py.folder,
      }),
    );
    if (mism > 0 || !snapOk || compared < 5) failed++;
  }
  if (failed) {
    console.error(`FAIL ${failed} symbol(s)`);
    return 1;
  }
  console.log('OK compare-hk-pe');
  return 0;
}

const self = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (self.toLowerCase() === invoked.toLowerCase()) {
  main().then((c) => {
    process.exitCode = c;
  });
}
