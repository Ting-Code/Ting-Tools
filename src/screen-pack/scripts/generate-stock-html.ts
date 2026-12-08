/**
 * 9:16 screen-pack HTML（TS）。必须 --out，默认不写 episodes。
 *   npx tsx src/screen-pack/scripts/generate-stock-html.ts 600519 --out D:\tmp\ting-screen-html
 */
import fs from 'node:fs';
import path from 'node:path';
import { resolveCodeBasic } from '../../stock-data/codes.js';
import { loadSecurityNames } from '../../stock-data/names.js';
import { fetchDaily } from '../../stock-data/market.js';
import {
  readQuarterlyProfit,
  readQuarterlyBalance,
  readDividends,
} from '../../stock-data/em-cache.js';
import {
  buildFundamentalPanelFromTables,
  buildValuationSeries,
  currentSnapshot,
} from '../../stock-screener/analysis.js';
import { renderHtml } from '../render-report.js';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    console.log('用法: generate-stock-html <代码> --out <目录> [--theme ...] [--date YYYY-MM-DD] [--start 2018-01-01]');
    console.log('写出 index.html + meta.json + cache csv；不默认写 episodes。');
    return 0;
  }
  const out = argValue(args, '--out');
  const themeArg = argValue(args, '--theme');
  const dateArg = argValue(args, '--date') || todayIso();
  const start = argValue(args, '--start') || '2018-01-01';
  const skip = new Set([out, themeArg, dateArg, start].filter(Boolean) as string[]);
  const query = args.find((a) => !a.startsWith('-') && !skip.has(a));
  if (!query || !out) {
    console.error('需要 <代码> 与 --out <目录>');
    return 2;
  }

  const { code, display: d0 } = resolveCodeBasic(query);
  const name = loadSecurityNames().get(code) || d0;
  const theme = (themeArg || name).trim();

  console.log('[1/4] daily', code);
  const daily = await fetchDaily(code, { startDate: start, adjust: 'qfq' });
  const dailyVal = await fetchDaily(code, { startDate: start, adjust: 'bfq' });
  console.log('  bars', daily.length, 'last', daily.at(-1)?.date, 'close', daily.at(-1)?.close);

  console.log('[2/4] fundamentals');
  const profit = await readQuarterlyProfit(code);
  const balance = await readQuarterlyBalance(code);
  const dividends = await readDividends(code);
  const fundamentals = buildFundamentalPanelFromTables(profit, balance);
  console.log('  quarters', fundamentals.length, 'dividends', dividends.length);

  console.log('[3/4] valuation');
  const valuation = buildValuationSeries(fundamentals, dailyVal, dividends);
  const snap = currentSnapshot(fundamentals, dailyVal, dividends);
  console.log('  points', valuation.length, 'PE', snap.pe, 'PB', snap.pb);

  const root = path.resolve(out);
  fs.mkdirSync(root, { recursive: true });
  const htmlPath = path.join(root, 'index.html');
  const cacheDir = path.join(root, 'cache');
  fs.mkdirSync(cacheDir, { recursive: true });

  console.log('[4/4] render ->', root);
  renderHtml({ name, code, daily, fundamentals, valuation, snap, outPath: htmlPath });

  const csv = (file: string, rows: Array<Record<string, unknown>>) => {
    if (!rows.length) {
      fs.writeFileSync(file, '', 'utf-8');
      return;
    }
    const cols = Object.keys(rows[0]!);
    const esc = (v: unknown) => {
      if (v == null) return '';
      if (typeof v === 'boolean') return v ? 'True' : 'False';
      const s = String(v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    fs.writeFileSync(
      file,
      '\ufeff' + [cols.join(',')].concat(rows.map((r) => cols.map((c) => esc(r[c])).join(','))).join('\n') + '\n',
      'utf-8',
    );
  };
  csv(
    path.join(cacheDir, 'daily.csv'),
    daily.map((b) => ({ ...b })),
  );
  csv(
    path.join(cacheDir, 'fundamentals.csv'),
    fundamentals.map((r) => ({ ...r })),
  );
  csv(
    path.join(cacheDir, 'valuation.csv'),
    valuation.map((r) => ({ ...r })),
  );

  const meta = {
    theme,
    date: dateArg,
    code,
    name,
    generated_at: new Date().toISOString().slice(0, 19),
    html: 'index.html',
    format: '9:16-ppt-deck',
    source: 'typescript-screen-pack',
    note: 'TS Plotly CDN deck；默认不写 episodes',
  };
  fs.writeFileSync(path.join(root, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf-8');
  console.log('DONE', htmlPath);
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
