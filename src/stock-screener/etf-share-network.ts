/**
 * ETF 周份额外网补齐边界。
 * TS：`etf-ensure-weeks` / `holdings.fetchSseEtfShares`+`fetchBoardCaps`（沪市周包+caps）。
 * 深市 szse 分段 CSV、全量 Python 编排：`--python` 仍转发 etf_market_share.py。
 */
export const ETF_SHARE_NETWORK_STATUS = {
  migrated: 'partial',
  offline: 'src/stock-screener/etf-share-offline.ts',
  tsRefresh: 'src/stock-screener/etf-ensure-weeks.ts (SSE shares + board caps)',
  pythonRefresh: 'tools/stock-screener/scripts/etf_market_share.py（含深市 szse 分段）',
  pythonCli: 'npm run ting -- screener etf-share --refresh --python',
  note: '默认 --refresh 走 TS ensureWeeks；深市补历史 CSV 用 --python。',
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
