/**
 * screen-pack 数据层（无 plotly HTML）。必须 --out，默认不写 episodes。
 *   npx tsx src/screen-pack/scripts/generate-stock-data.ts 600519 --out D:\tmp\ting-screen-data
 */
import fs from 'node:fs';
import path from 'node:path';
import { resolveCodeBasic } from '../../stock-data/codes.js';
import { loadSecurityNames } from '../../stock-data/names.js';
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
} from '../../stock-screener/analysis.js';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function csvEscape(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function writeCsv(file: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) {
    fs.writeFileSync(file, '', 'utf-8');
    return;
  }
  const cols = Object.keys(rows[0]!);
  const lines = [cols.join(',')].concat(
    rows.map((r) => cols.map((c) => csvEscape(r[c])).join(',')),
  );
  fs.writeFileSync(file, '\ufeff' + lines.join('\n') + '\n', 'utf-8');
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const out = argValue(args, '--out');
  const start = argValue(args, '--start') || '2018-01-01';
  const query = args.find((a) => !a.startsWith('-') && a !== out && a !== start);
  if (!query || !out) {
    console.error('用法: generate-stock-data <代码或名称> --out <目录> [--start 2018-01-01]');
    console.error('只写 daily/fundamentals/valuation csv + snapshot/meta；9:16 HTML 仍用 Python。');
    return 2;
  }
  const { code, display: d0 } = resolveCodeBasic(query);
  const name = loadSecurityNames().get(code) || d0;
  const profit = await readQuarterlyProfit(code);
  const balance = await readQuarterlyBalance(code);
  const dividends = await readDividends(code);
  const fundamentals = buildFundamentalPanelFromTables(profit, balance);
  const daily = fetchTdxDaily(code, { startDate: start });
  const dailyBfq = fetchTdxDaily(code, { startDate: start }); // TS day 默认不复权路径与 bfq 读取一致时复用
  const valuation = buildValuationSeries(fundamentals, dailyBfq, dividends);
  const snap = currentSnapshot(fundamentals, dailyBfq, dividends);
  const pePct = percentile(valuation.map((r) => r.pe), snap.pe);
  const pbPct = percentile(valuation.map((r) => r.pb), snap.pb);

  const dir = path.resolve(out);
  fs.mkdirSync(dir, { recursive: true });
  writeCsv(
    path.join(dir, 'daily.csv'),
    daily.map((b) => ({ ...b })),
  );
  writeCsv(
    path.join(dir, 'fundamentals.csv'),
    fundamentals.map((r) => ({ ...r })),
  );
  writeCsv(
    path.join(dir, 'valuation.csv'),
    valuation.map((r) => ({ ...r })),
  );
  const snapshot = {
    code,
    name,
    asof: snap.asof,
    price: snap.price,
    pe: snap.pe,
    pb: snap.pb,
    div_yield_pct: snap.div_yield_pct,
    report_date: snap.report_date,
    pe_percentile: pePct,
    pb_percentile: pbPct,
    series_points: valuation.length,
    source: 'typescript-screen-pack-data',
    note: '无 plotly HTML；对照 Python cache 的 csv/快照',
  };
  fs.writeFileSync(path.join(dir, 'snapshot.json'), JSON.stringify(snapshot, null, 2) + '\n', 'utf-8');
  fs.writeFileSync(
    path.join(dir, 'meta.json'),
    JSON.stringify(
      {
        code,
        name,
        format: 'screen-pack-data-only',
        html: null,
        generated_by: 'generate-stock-data.ts',
      },
      null,
      2,
    ) + '\n',
    'utf-8',
  );
  console.log(JSON.stringify(snapshot));
  console.error('wrote ' + dir);
  return 0;
}

main().then((c) => (process.exitCode = c));
