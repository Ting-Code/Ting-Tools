/**
 * 对照：TS fetchSseEtfShares(+可选 caps) vs 本地 weeks JSON / Python akshare。
 *   npx tsx src/stock-screener/scripts/compare-sse-week.ts 20261204
 * 默认只对照已有 JSON（不写盘）；加 --fetch 才打外网。
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { findRepoRoot } from '../../shared/paths.js';
import { fetchBoardCaps, fetchSseEtfShares, yyyymmdd } from '../../stock-data/holdings.js';

function almost(a: number | null | undefined, b: number | null | undefined, rel = 1e-9): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  const d = Math.abs(a - b);
  return d <= 1e-3 || d <= rel * Math.max(Math.abs(a), Math.abs(b));
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const doFetch = args.includes('--fetch');
  const dayArg = args.find((a) => !a.startsWith('-')) || '20261204';
  const day = yyyymmdd(dayArg);
  const repo = findRepoRoot();
  const weekFile = path.join(repo, 'cache', 'etf_holdings_src', 'weeks', `${day}.json`);
  if (!fs.existsSync(weekFile)) {
    console.error('missing week json', weekFile);
    return 2;
  }
  const local = JSON.parse(fs.readFileSync(weekFile, 'utf8')) as {
    shares: Record<string, number | null>;
    caps: Record<string, number> | null;
  };
  const codes = Object.keys(local.shares).sort();

  if (!doFetch) {
    console.log(
      JSON.stringify({
        mode: 'cache-only',
        day,
        codes: codes.length,
        nonnull: codes.filter((c) => local.shares[c] != null).length,
        caps: local.caps,
        note: '加 --fetch 打上交所对照',
      }),
    );
    return 0;
  }

  console.log('fetch SSE', day);
  const rows = await fetchSseEtfShares(day);
  const by = new Map(rows.map((r) => [r.code, r.shares]));
  let mism = 0;
  let compared = 0;
  for (const code of codes) {
    const loc = local.shares[code];
    if (loc == null) continue;
    const remote = by.get(code);
    compared++;
    if (!almost(loc, remote ?? null, 1e-6)) {
      mism++;
      if (mism <= 8) console.error(`share mismatch ${code}: local=${loc} sse=${remote}`);
    }
  }

  let capsOk: boolean | null = null;
  let capsRemote: Record<string, number> | null = null;
  try {
    capsRemote = await fetchBoardCaps(day);
    if (local.caps && capsRemote) {
      capsOk =
        almost(local.caps.all, capsRemote.all, 1e-6) &&
        almost(local.caps.star, capsRemote.star, 1e-6) &&
        almost(local.caps.chinext, capsRemote.chinext, 1e-6);
    }
  } catch (e) {
    console.error('caps fetch failed', e);
    capsOk = false;
  }

  // optional python spot check on one code
  let pyOk: boolean | null = null;
  try {
    const py = `
import json
from akshare import fund_etf_scale_sse
raw = fund_etf_scale_sse(date="${day}")
row = raw[raw["基金代码"].astype(str).str.zfill(6)=="510300"]
print(float(row["基金份额"].iloc[0]) if len(row) else "nan")
`.trim();
    const r = spawnSync('python', ['-c', py], { encoding: 'utf-8' });
    if (r.status === 0) {
      const pyShare = Number((r.stdout || '').trim());
      const tsShare = by.get('510300');
      pyOk = almost(pyShare, tsShare ?? null, 1e-6);
      console.log('py 510300', pyShare, 'ts', tsShare, 'ok', pyOk);
    }
  } catch {
    pyOk = null;
  }

  console.log(
    JSON.stringify({
      day,
      compared,
      mismatches: mism,
      sse_rows: rows.length,
      caps_ok: capsOk,
      caps_remote: capsRemote,
      py_510300_ok: pyOk,
    }),
  );
  return mism === 0 && capsOk !== false && pyOk !== false ? 0 : 1;
}

main().then((c) => {
  process.exitCode = c;
});
