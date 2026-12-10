/**
 * 恒生科技板块 PE 录屏页（对齐 generate_hstech_sector.py 口径与权重）。
 *   npx tsx src/screen-pack/scripts/generate-hstech-sector.ts --out D:\tmp\ting-hstech
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot, episodeDir, cacheDir } from '../../shared/paths.js';
import { resolveCodeBasic, hkCode5 } from '../../stock-data/codes.js';
import { loadSecurityNames } from '../../stock-data/names.js';
import { fetchTdxDaily } from '../../stock-data/tdx-day.js';
import { readQuarterlyProfit, readQuarterlyBalance, readFxHkdcnyc } from '../../stock-data/em-cache.js';
import {
  buildFundamentalPanelFromTables,
  buildValuationSeries,
  currentSnapshot,
  percentile,
} from '../../stock-screener/analysis.js';
import { writeValuationGroupPage } from '../../stock-screener/valuation-group.js';

/** HSI Aug-2026 review 近似权重（与 Python 一致，勿改口径）。 */
export const WEIGHTS: Record<string, number> = {
  '00700': 8.0,
  '01810': 8.0,
  '09988': 8.0,
  '03690': 8.0,
  '01211': 8.0,
  '09999': 7.5,
  '00981': 6.3,
  '09618': 5.06,
  '01024': 3.32,
  '09888': 4.08,
  '09961': 3.55,
  '09868': 2.17,
  '02015': 1.89,
  '00300': 1.74,
  '06690': 1.49,
  '09626': 1.24,
  '00992': 2.2,
  '01347': 0.94,
  '00285': 0.81,
  '02382': 1.59,
  '06618': 1.94,
  '00241': 0.94,
  '09866': 0.6,
  '00020': 1.32,
  '09660': 2.07,
};

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function roundNum(v: unknown, nd: number): number | null {
  if (v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Number(n.toFixed(nd));
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    console.log('用法: generate-hstech-sector [--date YYYY-MM-DD] [--out 目录]');
    console.log('口径: 上一报告期股东应占溢利(年化)+本季末价；板块 PE/PB=权重加权。');
    return 0;
  }
  const day = argValue(args, '--date') || todayIso();
  const outRoot = argValue(args, '--out');
  const repo = findRepoRoot();
  const theme = '恒生科技板块PE';
  const names = loadSecurityNames();
  const fx = await readFxHkdcnyc(repo);
  const items = [];
  const weights: number[] = [];
  for (const [code5, w] of Object.entries(WEIGHTS)) {
    const query = `${code5}.HK`;
    try {
      const { code, display: d0 } = resolveCodeBasic(query);
      const display = names.get(hkCode5(code)) || names.get(code) || d0;
      const profit = await readQuarterlyProfit(code);
      const balance = await readQuarterlyBalance(code);
      const panel = buildFundamentalPanelFromTables(profit, balance, { market: 'hk' });
      const daily = fetchTdxDaily(code, { startDate: '2013-01-01' });
      const val = buildValuationSeries(panel, daily, [], { fx });
      const snap = currentSnapshot(panel, daily, [], { fx });
      const pePct = percentile(val.map((r) => r.pe), snap.pe);
      const pbPct = percentile(val.map((r) => r.pb), snap.pb);
      items.push({
        name: display,
        code,
        series: val,
        weight: w,
        summary: {
          code,
          name: display,
          market: 'hk',
          asof: snap.asof,
          price: roundNum(snap.price, 2),
          pe: roundNum(snap.pe, 2),
          pb: roundNum(snap.pb, 2),
          div_yield_pct: null,
          report_date: snap.report_date,
          pe_percentile: roundNum(pePct, 1),
          pb_percentile: roundNum(pbPct, 1),
          div_percentile: null,
          currency_price: 'HKD',
        },
      });
      weights.push(w);
      console.error(`ok ${code5} ${display} pe=${snap.pe} w=${w}`);
    } catch (e) {
      console.error(`skip ${code5}:`, e instanceof Error ? e.message : e);
    }
  }
  if (!items.length) {
    console.error('无可用成分');
    return 1;
  }
  const folder = outRoot
    ? path.join(outRoot, `${day}_${theme}`)
    : episodeDir('finance', day, theme, repo);
  const page = writeValuationGroupPage(theme, items, folder, {
    heading: '恒生科技 · 权重加权估值',
    lead: '口径：上一报告期股东应占溢利(年化) + 本季末价；板块 PE/PB = 权重加权。港股无扣非时用股东应占溢利近似。',
  });
  const cache = outRoot ? path.join(outRoot, 'cache', `${day}_${theme}`) : cacheDir(`${day}_${theme}`, repo);
  fs.mkdirSync(cache, { recursive: true });
  fs.writeFileSync(
    path.join(cache, 'weights.json'),
    JSON.stringify({ weights: WEIGHTS, source: 'typescript', asof: day }, null, 2) + '\n',
    'utf-8',
  );
  fs.writeFileSync(
    path.join(folder, 'meta.json'),
    JSON.stringify(
      {
        niche: 'finance',
        theme,
        date: day,
        count: items.length,
        html: path.basename(page),
        source: 'typescript',
        data_tool: 'src/screen-pack/scripts/generate-hstech-sector.ts',
      },
      null,
      2,
    ) + '\n',
    'utf-8',
  );
  console.log(JSON.stringify({ page, count: items.length, folder }));
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
