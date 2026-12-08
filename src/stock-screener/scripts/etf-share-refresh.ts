/**
 * 外网补 ETF 周份额：TS ensureWeeks（沪）+ ensureSzse（深）；--python 仍转发全量 Python。
 */
import { GROUPS, weeklyOhlc } from '../etf-share-offline.js';
import { ensureWeeks } from '../etf-ensure-weeks.js';
import { ensureSzse } from '../etf-ensure-szse.js';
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
  const szCodes = new Set<string>();
  for (const spec of GROUPS) {
    for (const [code, name] of names) {
      if (!name.includes(spec.token)) continue;
      (isSh(code) ? shCodes : szCodes).add(code);
    }
  }
  const dates = new Set<string>();
  for (const spec of GROUPS) {
    const daily = fetchIndexDaily(spec.index, { startDate: '2013-01-01' });
    for (const b of weeklyOhlc(daily)) dates.add(b.date);
  }
  const sorted = [...dates].sort();
  console.log(
    JSON.stringify({
      ...ETF_SHARE_NETWORK_STATUS,
      mode: 'ts-ensure-weeks+szse',
      sh: shCodes.size,
      sz: szCodes.size,
      days: sorted.length,
    }),
  );
  const n = await ensureWeeks(sorted, [...shCodes].sort(), { repoRoot });
  console.log(`TS ensureWeeks done, attempted ${n} missing days`);
  const end = sorted.at(-1) || new Date().toISOString().slice(0, 10);
  const sz = await ensureSzse([...szCodes].sort(), '2013-01-03', end, repoRoot);
  console.log(`TS ensureSzse done`, sz.stats);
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
    console.error('TS 刷新失败，可加 --python 回退：', e instanceof Error ? e.message : e);
    return 1;
  }
}

main().then((c) => {
  process.exitCode = c;
});
