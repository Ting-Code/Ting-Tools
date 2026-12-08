/**
 * 多股估值总览（TS）。
 *   npx tsx src/stock-screener/scripts/generate-valuation-group.ts 600519 300750 --title smoke --out D:\tmp\ting-val-group
 */
import path from 'node:path';
import { findRepoRoot, cacheDir } from '../../shared/paths.js';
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
} from '../analysis.js';
import { writeValuationGroupPage } from '../valuation-group.js';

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

async function analyzeOne(query: string, start: string) {
  const { code, display: display0 } = resolveCodeBasic(query);
  const names = loadSecurityNames();
  const display = names.get(code) || display0;
  const profit = await readQuarterlyProfit(code);
  const balance = await readQuarterlyBalance(code);
  const dividends = await readDividends(code);
  const panel = buildFundamentalPanelFromTables(profit, balance);
  const daily = fetchTdxDaily(code, { startDate: start });
  const val = buildValuationSeries(panel, daily, dividends);
  const snap = currentSnapshot(panel, daily, dividends);
  const pePct = percentile(val.map((r) => r.pe), snap.pe);
  const pbPct = percentile(val.map((r) => r.pb), snap.pb);
  const divPct = percentile(val.map((r) => r.div_yield_pct), snap.div_yield_pct);
  const summary = {
    code,
    name: display,
    market: snap.market,
    asof: snap.asof,
    price: roundNum(snap.price, 2),
    pe: roundNum(snap.pe, 2),
    pb: roundNum(snap.pb, 2),
    div_yield_pct: roundNum(snap.div_yield_pct, 2),
    report_date: snap.report_date,
    pe_percentile: roundNum(pePct, 1),
    pb_percentile: roundNum(pbPct, 1),
    div_percentile: roundNum(divPct, 1),
    currency_price: 'CNY',
  };
  return { name: display, code, series: val, summary };
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help') || !args.length) {
    console.log('用法: generate-valuation-group <代码...> --title <名> [--heading ...] [--out 目录] [--weights a,b]');
    return args.includes('-h') || args.includes('--help') ? 0 : 2;
  }
  const title = argValue(args, '--title') || 'group';
  const heading = argValue(args, '--heading') || title;
  const lead = argValue(args, '--lead');
  const outRoot = argValue(args, '--out');
  const start = argValue(args, '--start') || '2015-01-01';
  const weightsRaw = argValue(args, '--weights');
  const codes = args.filter((a) => !a.startsWith('-') && a !== title);
  // filter out values of known flags
  const skip = new Set<string>();
  for (const flag of ['--title', '--heading', '--lead', '--out', '--start', '--weights']) {
    const v = argValue(args, flag);
    if (v) skip.add(v);
  }
  const queries = args.filter((a) => !a.startsWith('-') && !skip.has(a));
  if (!queries.length) {
    console.error('需要至少一个代码');
    return 2;
  }
  const weights = weightsRaw
    ? weightsRaw.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n))
    : null;
  if (weights && weights.length !== queries.length) {
    console.error('--weights 个数必须与股票只数相同');
    return 2;
  }

  const items = [];
  for (let i = 0; i < queries.length; i++) {
    const one = await analyzeOne(queries[i]!, start);
    items.push({
      ...one,
      weight: weights ? weights[i]! : null,
    });
    console.error(`ok ${one.code} ${one.name} pe=${one.summary.pe}`);
  }
  const asof = items.map((x) => String(x.summary.asof || '')).filter(Boolean).sort().at(-1) || 'na';
  const repo = findRepoRoot();
  const folder = outRoot
    ? path.join(outRoot, `pe_${title}_${asof}`)
    : cacheDir(`pe_${title}_${asof}`, repo);
  const page = writeValuationGroupPage(title, items, folder, { heading, lead: lead || undefined });
  console.log(JSON.stringify({ title, heading, asof, count: items.length, page }));
  console.error('wrote ' + page);
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
