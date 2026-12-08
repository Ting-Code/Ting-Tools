/**
 * 对照 HEAD 筛选规则（纯计算，不打交易所外网）。
 *   npx tsx src/stock-screener/scripts/compare-etf-heads.ts
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepoRoot } from '../../shared/paths.js';
import { selectHeads, HEAD_LIMIT, HEAD_RATIO } from '../etf-heads.js';

const SAMPLE = [
  { code: '510300', aum: 100 },
  { code: '510310', aum: 50 },
  { code: '510330', aum: 3 },
  { code: '159919', aum: 20 },
  { code: '510300A', aum: 2 },
  { code: 'x1', aum: 15 },
  { code: 'x2', aum: 14 },
  { code: 'x3', aum: 13 },
  { code: 'x4', aum: 12 },
  { code: 'x5', aum: 11 },
  { code: 'x6', aum: 10 },
];

function pythonSelect(repoRoot: string): string[] {
  const repoPosix = repoRoot.replace(/\\/g, '/');
  const py = [
    'import json,sys',
    "sys.path.insert(0, r'" + repoPosix + "/tools/stock-screener/src')",
    'from etf_share import _select_heads, HEAD_RATIO, HEAD_LIMIT',
    'rows=' + JSON.stringify(SAMPLE),
    'assert HEAD_RATIO==0.02 and HEAD_LIMIT==8',
    'print(json.dumps([r["code"] for r in _select_heads(rows)]))',
  ].join('\n');
  const r = spawnSync('python', ['-c', py], { encoding: 'utf-8', cwd: repoRoot });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error('python failed');
  }
  return JSON.parse(r.stdout);
}

function main(): number {
  const repoRoot = findRepoRoot();
  const py = pythonSelect(repoRoot);
  const ts = selectHeads(SAMPLE).map((r) => r.code);
  console.log('HEAD_RATIO=' + HEAD_RATIO + ' HEAD_LIMIT=' + HEAD_LIMIT);
  console.log('py=' + JSON.stringify(py));
  console.log('ts=' + JSON.stringify(ts));
  if (JSON.stringify(py) !== JSON.stringify(ts)) {
    console.error('FAIL head list mismatch');
    return 1;
  }
  console.log('OK selectHeads 对照通过');
  return 0;
}

const self = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (self.toLowerCase() === invoked.toLowerCase()) process.exitCode = main();
