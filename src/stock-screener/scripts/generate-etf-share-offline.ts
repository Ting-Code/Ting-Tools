/**
 * 离线生成头部 ETF 持有规模页（只用本地 weeks/szse + 通达信，不打外网）。
 *   npx tsx src/stock-screener/scripts/generate-etf-share-offline.ts --out D:\tmp\ting-etf-share-smoke
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepoRoot } from '../../shared/paths.js';
import { buildEtfMarketShareOffline } from '../etf-share-offline.js';
import { writeEtfPage } from '../etf-page.js';

function parseArgs(argv: string[]) {
  let outDir: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--out' && i + 1 < argv.length) outDir = argv[++i]!;
  }
  return { outDir };
}

async function main(): Promise<number> {
  const { outDir } = parseArgs(process.argv.slice(2));
  if (!outDir) {
    console.log('用法: npx tsx src/stock-screener/scripts/generate-etf-share-offline.ts --out <目录>');
    console.log('必须显式 --out（建议 D:\\\\tmp\\\\...），避免污染正式 cache。');
    console.log('外网补周份额：npm run ting -- screener etf-share --refresh（转发 Python，不在 TS 爬）。');
    return 2;
  }
  const repoRoot = findRepoRoot();
  const groups = await buildEtfMarketShareOffline(repoRoot);
  const asof = String(groups[0]!.asof).slice(0, 10);
  const folder = path.join(outDir, `etf_market_share_${asof}`);
  fs.mkdirSync(folder, { recursive: true });

  const weeklyLines = [
    'group,label,date,heads,open,high,low,close,aum,market_cap,share_pct,shares',
  ];
  for (const g of groups) {
    for (const r of g.weekly) {
      weeklyLines.push(
        [
          r.group,
          r.label,
          r.date,
          `"${r.heads}"`,
          r.open,
          r.high,
          r.low,
          r.close,
          r.aum,
          r.market_cap ?? '',
          r.share_pct ?? '',
          r.shares,
        ].join(','),
      );
    }
  }
  fs.writeFileSync(path.join(folder, 'weekly.csv'), weeklyLines.join('\n') + '\n', 'utf8');

  const membersLines = ['group,code,name,aum_yi,shares_yi'];
  for (const g of groups) {
    for (const m of g.members) {
      membersLines.push([m.group, m.code, m.name, m.aum_yi, m.shares_yi].join(','));
    }
  }
  fs.writeFileSync(path.join(folder, 'members.csv'), membersLines.join('\n') + '\n', 'utf8');

  const page = writeEtfPage(groups, path.join(folder, 'index.html'));
  const meta = {
    asof,
    note: 'TS offline：持有规模占板块总市值；不请求外网补份额',
    source: 'typescript-etf-share-offline',
    groups: groups.map((g) => {
      const last = g.weekly[g.weekly.length - 1]!;
      return {
        id: g.id,
        label: g.label,
        market: g.market_name,
        index: g.index,
        etf_count: g.members.length,
        last_week_share_pct: last.share_pct == null ? null : Math.round(last.share_pct * 10000) / 10000,
        last_aum_yi: Math.round((last.aum / 1e8) * 100) / 100,
        last_cap_yi: last.market_cap == null ? null : Math.round((last.market_cap / 1e8) * 100) / 100,
        flow: g.flow.text,
        members: g.members.map((m) => `${m.code} ${m.name}`).join('、'),
      };
    }),
  };
  fs.writeFileSync(path.join(folder, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');
  console.log(JSON.stringify(meta, null, 2));
  console.error('wrote ' + page);
  return 0;
}

const self = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (self.toLowerCase() === invoked.toLowerCase()) {
  main().then((c) => {
    process.exitCode = c;
  });
}
