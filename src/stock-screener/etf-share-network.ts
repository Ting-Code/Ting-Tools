/**
 * ETF 周份额外网补齐边界。
 * TS：ensureWeeks（沪市+caps）+ ensureSzse（深市分段 CSV）。
 * --python：仍转发 etf_market_share.py 全量编排。
 */
export const ETF_SHARE_NETWORK_STATUS = {
  migrated: 'partial',
  offline: 'src/stock-screener/etf-share-offline.ts',
  tsRefresh: 'etf-ensure-weeks + etf-ensure-szse',
  pythonRefresh: 'tools/stock-screener/scripts/etf_market_share.py',
  pythonCli: 'npm run ting -- screener etf-share --refresh --python',
  note: '默认 --refresh 走 TS（沪+深）；完整旧编排可用 --python。',
} as const;

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { findRepoRoot } from '../shared/paths.js';

export function refreshEtfShareViaPython(repoRoot = findRepoRoot()): {
  ok: boolean;
  status: number | null;
  stdout: string;
  stderr: string;
} {
  const script = path.join(repoRoot, 'tools', 'stock-screener', 'scripts', 'etf_market_share.py');
  const r = spawnSync('python', [script], {
    cwd: repoRoot,
    encoding: 'utf-8',
    env: process.env,
  });
  return {
    ok: r.status === 0,
    status: r.status,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
  };
}
