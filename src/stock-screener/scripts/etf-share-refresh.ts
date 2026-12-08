/**
 * 外网补 ETF 周份额：优先 TS ensureWeeks（上交所+caps）；深市分段 CSV 仍可用 Python。
 *   npx tsx src/stock-screener/scripts/etf-share-refresh.ts
 *   npx tsx src/stock-screener/scripts/etf-share-refresh.ts --python
 */
import { GROUPS, weeklyOhlc } from '../etf-share-offline.js';
import { ensureWeeks } from '../etf-ensure-weeks.js';
import { ETF_SHARE_NETWORK_STATUS, refreshEtfShareViaPython } from '../etf-share-network.js';
import { findRepoRoot } from '../../shared/paths.js';
import { loadSecurityNames } from '../../stock-data/names.js';
import { fetchIndexDaily } from '../../stock-data/market.js';

function isSh(code: string): boolean {
  return code.startsWith('5') || code.startsWith('6');
}

async function refreshTs(): Promise<number> {
  const repoRoot = findRepoRoot();
  const names = loadSecurityNames();
  const shCodes = new Set<string>();
  for (const spec of GROUPS) {
    for (const [code, name] of names) {
      if (name.includes(spec.token) && isSh(code)) shCodes.add(code);
    }
  }
  // weekly dates from index OHLC (same as offline builder)
  const dates = new Set<string>();
  for (const spec of GROUPS) {
    const daily = fetchIndexDaily(spec.index, { startDate: '2013-01-01' });
    for (const b of weeklyOhlc(daily)) dates.add(b.date);
  }
  const sorted = [...dates].sort();
  console.log(JSON.stringify({ ...ETF_SHARE_NETWORK_STATUS, mode: 'ts-ensure-weeks', sh: shCodes.size, days: sorted.length }));
  const n = await ensureWeeks(sorted, [...shCodes].sort(), { repoRoot });
  console.log(`TS ensureWeeks done, touched/attempted ${n} missing days`);
  // rebuild offline page is caller's job
  return 0;
}

async function main(): Promise<number> {
  const py = process.argv.includes('--python');
  if (py) {
    console.log(JSON.stringify(ETF_SHARE_NETWORK_STATUS, null, 2));
    console.log('转发 Python 全量刷新…');
    const r = refreshEtfShareViaPython(findRepoRoot());
    if (r.stdout) process.stdout.write(r.stdout);
    if (r.stderr) process.stderr.write(r.stderr);
    return r.ok ? 0 : r.status && r.status !== 0 ? r.status : 1;
  }
  try {
    return await refreshTs();
  } catch (e) {
    console.error('TS ensureWeeks 失败，可加 --python 回退：', e instanceof Error ? e.message : e);
    return 1;
  }
}

main().then((c) => {
  process.exitCode = c;
});
