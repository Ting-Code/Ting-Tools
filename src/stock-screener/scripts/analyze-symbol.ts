/**
 * 官方 PE/PB 快照 + 可选估值 HTML（TypeScript）。
 *   npx tsx src/stock-screener/scripts/analyze-symbol.ts 600519
 *   npx tsx src/stock-screener/scripts/analyze-symbol.ts 00700 --html --out D:\\tmp\\ting-hk-pe
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepoRoot, cacheDir } from '../../shared/paths.js';
import { resolveCodeBasic, isHk, hkCode5 } from '../../stock-data/codes.js';
import { loadSecurityNames } from '../../stock-data/names.js';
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
  percentile,
} from '../analysis.js';
import { writeValuationPage, writeValuationData } from '../valuation-page.js';

function mainArgs(argv: string[]) {
  const codes: string[] = [];
  let start: string | undefined;
  let html = false;
  let outDir: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--start' && i + 1 < argv.length) {
      start = argv[++i]!;
      continue;
    }
    if (a === '--out' && i + 1 < argv.length) {
      outDir = argv[++i]!;
      continue;
    }
    if (a === '--html') {
      html = true;
      continue;
    }
    if (a === '-h' || a === '--help') return { help: true as const, codes, start, html, outDir };
    if (!a.startsWith('-')) codes.push(a);
  }
  return { help: false as const, codes, start, html, outDir };
}

function roundNum(v: unknown, nd: number): number | null {
  if (v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Number(n.toFixed(nd));
}

async function analyzeOne(
  query: string,
  startOpt: string | undefined,
  repoRoot: string,
  opts: { html: boolean; outDir?: string },
) {
  const { code, display: display0 } = resolveCodeBasic(query);
  const hk = isHk(code);
  const folderCode = hk ? hkCode5(code) : code;
  const names = loadSecurityNames();
  const display = names.get(folderCode) || names.get(code) || display0;
  const start = startOpt ?? (hk ? '2013-01-01' : '2015-01-01');
  const profit = await readQuarterlyProfit(code);
  const balance = await readQuarterlyBalance(code);
  const dividends = await readDividends(code);
  const panel = buildFundamentalPanelFromTables(profit, balance, { market: hk ? 'hk' : 'a' });
  const fx = hk ? await readFxHkdcnyc(repoRoot) : undefined;
  const daily = fetchTdxDaily(code, { startDate: start });
  const val = buildValuationSeries(panel, daily, dividends, { fx });
  const snap = currentSnapshot(panel, daily, dividends, { fx });
  const pePct = percentile(
    val.map((r) => r.pe),
    snap.pe,
  );
  const pbPct = percentile(
    val.map((r) => r.pb),
    snap.pb,
  );
  const divPct = percentile(
    val.map((r) => r.div_yield_pct),
    snap.div_yield_pct,
  );
  const asof = snap.asof;
  // Python: cache/pe_<hk5|code>_<asof>/
  const outFolder = opts.outDir
    ? path.join(opts.outDir, `pe_${folderCode}_${asof}`)
    : opts.html
      ? cacheDir(`pe_${folderCode}_${asof}`, repoRoot)
      : cacheDir(`pe_${folderCode}_${asof.replace(/-/g, '')}`, repoRoot);

  const summary: Record<string, unknown> = {
    code: folderCode,
    name: display,
    display,
    market: snap.market,
    asof: snap.asof,
    price: opts.html ? roundNum(snap.price, 2) : snap.price,
    pe: opts.html ? roundNum(snap.pe, 2) : snap.pe,
    pb: opts.html ? roundNum(snap.pb, 2) : snap.pb,
    div_yield_pct: opts.html ? roundNum(snap.div_yield_pct, 2) : snap.div_yield_pct,
    report_date: snap.report_date,
    pe_percentile: opts.html ? roundNum(pePct, 1) : pePct,
    pb_percentile: opts.html ? roundNum(pbPct, 1) : pbPct,
    div_percentile: opts.html ? roundNum(divPct, 1) : divPct,
    series_points: val.length,
    price_adjust: hk ? 'unadjusted' : 'bfq',
    currency_price: hk ? 'HKD' : 'CNY',
    currency_financials: 'CNY',
    fx: hk ? 'HKDCNYC' : null,
    fx_cny_per_hkd: hk ? (opts.html ? roundNum(snap.fx_cny_per_hkd, 4) : snap.fx_cny_per_hkd) : null,
    price_cny: hk ? (opts.html ? roundNum(snap.price_cny, 2) : snap.price_cny) : null,
    source: 'typescript-stock-screener',
    note: opts.html
      ? 'TS valuation_page；可与 Python analyze_symbol 对照 series/snapshot'
      : 'HTML 可用 --html；本文件为口径快照。',
  };

  fs.mkdirSync(outFolder, { recursive: true });
  let htmlPath: string | null = null;
  if (opts.html) {
    htmlPath = writeValuationPage(display, folderCode, val, summary, outFolder);
  } else {
    writeValuationData(val, summary, outFolder);
  }
  return { outPath: path.join(outFolder, opts.html ? 'index.html' : 'snapshot.json'), payload: summary, htmlPath };
}

async function main(): Promise<number> {
  const parsed = mainArgs(process.argv.slice(2));
  if (parsed.help || !parsed.codes.length) {
    console.log('用法: npx tsx src/stock-screener/scripts/analyze-symbol.ts <代码> [...] [--html] [--out 目录]');
    console.log('A 股默认 start=2015-01-01；港股默认 2013-01-01。可用 --start 覆盖。');
    console.log('默认写出 cache/pe_<代码>_<行情日>/snapshot.json (+ series.csv)');
    console.log('--html 额外写出 index.html（对齐 Python valuation_page）');
    console.log('--out 指定根目录（冒烟请用 D:\\\\tmp\\\\...，勿污染正式 cache）');
    return parsed.help ? 0 : 2;
  }
  const repoRoot = findRepoRoot();
  for (const q of parsed.codes) {
    const { outPath, payload } = await analyzeOne(q, parsed.start, repoRoot, {
      html: parsed.html,
      outDir: parsed.outDir,
    });
    console.log(JSON.stringify(payload));
    console.error('wrote ' + outPath);
  }
  return 0;
}

const self = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (self.toLowerCase() === invoked.toLowerCase()) {
  main().then((c) => {
    process.exitCode = c;
  });
}
