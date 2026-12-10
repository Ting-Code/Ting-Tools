/**
 * 东财缓存同步 CLI（TypeScript，不经 Python/akshare）。
 *
 *   npx tsx src/stock-data/scripts/sync-em.ts symbol 600519 [--force]
 *   npx tsx src/stock-data/scripts/sync-em.ts symbol 00700 --force
 *   npx tsx src/stock-data/scripts/sync-em.ts fx [--force]
 *   npx tsx src/stock-data/scripts/sync-em.ts market [--start 2014-12-31] [--end YYYY-MM-DD] [--force] [--workers 3]
 *   npx tsx src/stock-data/scripts/sync-em.ts market-quarter 2024-12-31 [--force]
 */
import { resolveCodeBasic } from '../codes.js';
import {
  syncFxHkdcnyc,
  syncMarketMainQuarter,
  syncMarketMainRange,
  syncSymbolFundamentals,
} from '../em-sync.js';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('-h') || args.includes('--help')) {
    console.log(`用法:
  sync-em symbol <代码> [--force]
  sync-em fx [--force]
  sync-em market [--start ISO] [--end ISO] [--force] [--workers N]
  sync-em market-quarter <YYYY-MM-DD> [--force]
写出 tools/stock-data/cache/em_* parquet，供现有 TS 读取。`);
    return args.includes('-h') || args.includes('--help') ? 0 : 2;
  }
  const cmd = args[0]!;
  const force = args.includes('--force');
  if (cmd === 'symbol') {
    const q = args[1];
    if (!q || q.startsWith('-')) {
      console.error('需要股票代码');
      return 2;
    }
    const { code } = resolveCodeBasic(q);
    const r = await syncSymbolFundamentals(code, { force });
    console.log(JSON.stringify({ ...r, source: 'typescript' }, null, 2));
    return 0;
  }
  if (cmd === 'fx') {
    const r = await syncFxHkdcnyc({ force });
    console.log(JSON.stringify({ ...r, source: 'typescript' }));
    return 0;
  }
  if (cmd === 'market-quarter') {
    const day = args[1];
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      console.error('需要 YYYY-MM-DD');
      return 2;
    }
    const r = await syncMarketMainQuarter(day, { force });
    console.log(JSON.stringify({ ...r, source: 'typescript' }));
    return 0;
  }
  if (cmd === 'market') {
    const start = argValue(args, '--start');
    const end = argValue(args, '--end');
    const workers = Number(argValue(args, '--workers') || '3');
    const r = await syncMarketMainRange({ start, end, force, concurrency: workers });
    console.log(JSON.stringify({ ...r, source: 'typescript' }));
    return 0;
  }
  console.error('未知子命令: ' + cmd);
  return 2;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
