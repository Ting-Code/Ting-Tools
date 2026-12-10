/**
 * 全 A 历史 PE/PB 分位筛选（只读本地 em_market + 通达信日线；不拉外网）。
 * 对齐 screen_low_valuation.py 默认：双分位 <=20%，有效点 >=12。
 *
 *   npx tsx src/stock-screener/scripts/low-valuation.ts --out D:\tmp\ting-low-val --limit 200
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '../../shared/paths.js';
import { fetchTdxDaily } from '../../stock-data/tdx-day.js';
import { buildUniverse } from '../universe.js';
import { loadMarketPanels } from '../market-panel.js';
import { buildValuationSeries, percentile } from '../analysis.js';
import { writeRun } from '../cache-io.js';
import { loadSecurityNames } from '../../stock-data/names.js';
import { syncMarketMainRange } from '../../stock-data/em-sync.js';

const BOARD_CN: Record<string, string> = {
  main: '主板',
  chinext: '创业板',
  star: '科创板',
  bse: '北交所',
};

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function roundNum(v: unknown, nd: number): number | null {
  if (v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Number(n.toFixed(nd));
}

function isHit(row: Record<string, unknown>, peMax: number, pbMax: number, minPoints: number): boolean {
  if (row.error) return false;
  if (row.pe == null || row.pb == null) return false;
  if (row.pe_percentile == null || row.pb_percentile == null) return false;
  if (Number(row.pe_points || 0) < minPoints || Number(row.pb_points || 0) < minPoints) return false;
  return Number(row.pe_percentile) <= peMax && Number(row.pb_percentile) <= pbMax;
}

function analyzeOne(
  item: Record<string, unknown>,
  panel: import('../analysis.js').FundamentalRow[] | undefined,
): Record<string, unknown> {
  const code = String(item.code);
  const name = String(item.name || code);
  const board = String(item.board || '');
  const row: Record<string, unknown> = {
    code,
    name,
    board: BOARD_CN[board] || board,
    asof: null,
    price: null,
    pe: null,
    pe_percentile: null,
    pe_points: 0,
    pb: null,
    pb_percentile: null,
    pb_points: 0,
    report_date: null,
    error: null,
  };
  try {
    if (!panel || !panel.length) {
      row.error = '无财务';
      return row;
    }
    const daily = fetchTdxDaily(code, { startDate: '2015-01-01' });
    if (!daily.length) {
      row.error = '无日线';
      return row;
    }
    const series = buildValuationSeries(panel, daily, []);
    const last = daily[daily.length - 1]!;
    row.asof = last.date;
    row.price = roundNum(last.close, 2);
    if (!series.length) return row;
    const snap = series[series.length - 1]!;
    row.pe = roundNum(snap.pe, 2);
    row.pb = roundNum(snap.pb, 2);
    row.report_date = snap.prev_report_date;
    row.pe_points = series.filter((r) => r.pe != null).length;
    row.pb_points = series.filter((r) => r.pb != null).length;
    row.pe_percentile = roundNum(
      percentile(
        series.map((r) => r.pe),
        snap.pe,
      ),
      1,
    );
    row.pb_percentile = roundNum(
      percentile(
        series.map((r) => r.pb),
        snap.pb,
      ),
      1,
    );
    return row;
  } catch (e) {
    row.error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    return row;
  }
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    console.log('用法: low-valuation [--out D:\\tmp\\...] [--limit N] [--pe-max 20] [--pb-max 20] [--min-points 12] [--refresh-financials] [--fetch-workers N]');
    console.log('默认只读本地 em_market + 通达信；--refresh-financials 用 TS 同步东财全市场季度。');
    return 0;
  }
  const peMax = Number(argValue(args, '--pe-max') ?? 20);
  const pbMax = Number(argValue(args, '--pb-max') ?? 20);
  const minPoints = Number(argValue(args, '--min-points') ?? 12);
  const limit = Number(argValue(args, '--limit') ?? 0);
  const out = argValue(args, '--out');
  const vipdoc = argValue(args, '--vipdoc');
  const refreshFinancials = args.includes('--refresh-financials');
  const fetchWorkers = Number(argValue(args, '--fetch-workers') ?? 3);
  if (refreshFinancials) {
    console.log('[refresh-financials] sync em_market via TypeScript...');
    await syncMarketMainRange({ force: true, concurrency: fetchWorkers });
  }

  const t0 = Date.now();
  const panels = await loadMarketPanels();
  console.log(`market panels=${panels.size}`);
  const names = loadSecurityNames();
  let universe = buildUniverse(vipdoc, {
    boards: ['main', 'chinext', 'star', 'bse'],
    exclude_index: true,
    exclude_st: true,
  });
  if (limit > 0) universe = universe.slice(0, limit);
  console.log(
    `universe=${universe.length} pe<=${peMax} pb<=${pbMax} min_points=${minPoints}`,
  );

  const rows: Array<Record<string, unknown>> = [];
  let done = 0;
  for (const item of universe) {
    const code = String(item.code);
    if (!item.name && names.has(code)) item.name = names.get(code);
    const row = analyzeOne(item, panels.get(code));
    rows.push(row);
    done++;
    if (done % 200 === 0 || done === universe.length) {
      const elapsed = (Date.now() - t0) / 1000;
      const rate = done / (elapsed || 1);
      const nErr = rows.filter((r) => r.error).length;
      console.log(`${done}/${universe.length} ${rate.toFixed(1)}/s errors=${nErr} last=${row.code} ${row.name}`);
    }
  }

  const hits = rows
    .filter((r) => isHit(r, peMax, pbMax, minPoints))
    .sort((a, b) => {
      const ap = Number(a.pe_percentile);
      const bp = Number(b.pe_percentile);
      if (ap !== bp) return ap - bp;
      return Number(a.pb_percentile) - Number(b.pb_percentile);
    });

  console.log(`hits=${hits.length} / ${rows.length}`);
  for (const r of hits.slice(0, 15)) {
    console.log([r.code, r.name, r.board, r.pe, r.pe_percentile, r.pb, r.pb_percentile, r.asof].join('\t'));
  }

  if (out) {
    const dest = writeRun(
      'pe_pb_low',
      hits,
      {
        pe_max: peMax,
        pb_max: pbMax,
        min_points: minPoints,
        universe: universe.length,
        panels: panels.size,
        hit_size: hits.length,
        note: refreshFinancials ? 'TS low-valuation；已 --refresh-financials' : 'TS low-valuation；只读本地 cache',
        source: 'typescript',
      },
      { outDir: out, asof: (hits[0]?.asof as string) || null, repoRoot: findRepoRoot() },
    );
    // also write all rows for debug
    fs.writeFileSync(path.join(dest, 'all.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf-8');
    console.log('wrote ' + dest);
  }
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
