/**
 * 深市 ETF 份额分段补齐（TS）。
 *   npx tsx src/stock-screener/scripts/ensure-szse.ts --start 2013-01-03 --end 2026-12-04
 * 默认写入仓库 cache/etf_holdings_src/szse。用 --dry-cache 时仍写该目录（与 Python 相同位置）。
 * 不会删除已有 CSV，除非该分段需要重拉（Python 同样覆盖该分段文件）。
 */
import { ensureSzse } from '../etf-ensure-szse.js';
import { findRepoRoot } from '../../shared/paths.js';
import { loadSecurityNames } from '../../stock-data/names.js';
import { GROUPS } from '../etf-share-offline.js';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function isSh(code: string): boolean {
  return code.startsWith('5') || code.startsWith('6');
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const start = argValue(args, '--start') || '2013-01-03';
  const end = argValue(args, '--end');
  if (!end) {
    console.log('用法: ensure-szse --end YYYY-MM-DD [--start 2013-01-03]');
    return 2;
  }
  const names = loadSecurityNames();
  const sz = new Set<string>();
  for (const spec of GROUPS) {
    for (const [code, name] of names) {
      if (name.includes(spec.token) && !isSh(code)) sz.add(code);
    }
  }
  const result = await ensureSzse([...sz].sort(), start, end, findRepoRoot());
  console.log(JSON.stringify({ sz_codes: [...sz].sort(), ...result.stats }));
  return 0;
}

main().then((c) => {
  process.exitCode = c;
});
