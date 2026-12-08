/**
 * 离线对照 trends analyze（不抓外网）：同一份样本 JSON 分别喂 Python analyze 与 TS analyze。
 *   npx tsx src/platform-trends/scripts/compare-analyze.ts [样本.json]
 * 样本格式：[{ "platform": "bilibili", "items": [...], "error": null }, ...]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepoRoot } from '../../shared/paths.js';
import { analyze, type FetchResult } from '../analyze.js';

const DEFAULT_SAMPLE: FetchResult[] = [
  {
    platform: 'bilibili',
    items: [
      { kind: 'work', platform: 'bilibili', title: 'AI 大模型最新进展！', rank: 1, heat: 120000, niche: '科技', extra: { like: 3000 } },
      { kind: 'work', platform: 'bilibili', title: 'A股复盘：沪指震荡', rank: 2, heat: 80000, niche: '财经', extra: { like: '1200' } },
      { kind: 'work', platform: 'bilibili', title: '新能源车销量榜', rank: 3, heat: 50000, niche: '财经' },
      { kind: 'work', platform: 'bilibili', title: '猫咪搞笑合集', rank: 4, heat: 20000, niche: '萌宠' },
    ],
  },
  {
    platform: 'weibo',
    items: [
      { kind: 'topic', platform: 'weibo', title: '#AI大模型最新进展#', rank: 1, niche: '科技' },
      { kind: 'topic', platform: 'weibo', title: '沪指震荡', rank: 3, niche: '财经' },
      { kind: 'topic', platform: 'weibo', title: '某明星', rank: 5, niche: '未标注' },
    ],
  },
  { platform: 'douyin', items: [], error: 'timeout' },
];

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) o[k] = sortKeys((v as Record<string, unknown>)[k]);
    return o;
  }
  return v;
}

function pythonAnalyze(repoRoot: string, sample: unknown): unknown {
  const repoPosix = repoRoot.replace(/\\/g, '/');
  const py = [
    'import json,sys',
    "sys.path.insert(0, r'" + repoPosix + "/tools/platform-trends/src')",
    'from analyze import analyze, FetchResult',
    'from normalize import HotItem',
    'raw=json.loads(sys.stdin.read())',
    'res=[FetchResult(platform=r["platform"], items=[HotItem(**it) for it in r.get("items",[])], error=r.get("error")) for r in raw]',
    'rep=analyze(res)',
    'out={"bilibili_niches":rep.bilibili_niches,"weibo_niches":rep.weibo_niches,"overlaps":rep.overlaps,"summary":rep.summary}',
    'sys.stdout.write(json.dumps(out,ensure_ascii=False,sort_keys=True))',
  ].join('\n');
  const opts = { encoding: 'utf-8' as const, cwd: repoRoot, input: JSON.stringify(sample) };
  let r = spawnSync(process.env.PYTHON || 'python', ['-c', py], opts);
  if (r.error && !process.env.PYTHON) r = spawnSync('python3', ['-c', py], opts);
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error('python failed');
  }
  return JSON.parse(r.stdout);
}

function main(): number {
  const repoRoot = findRepoRoot();
  const arg = process.argv[2];
  const sample = arg ? JSON.parse(fs.readFileSync(arg, 'utf-8')) : DEFAULT_SAMPLE;
  const py = sortKeys(pythonAnalyze(repoRoot, sample));
  const rep = analyze(sample as FetchResult[]);
  const ts = sortKeys({
    bilibili_niches: rep.bilibili_niches,
    weibo_niches: rep.weibo_niches,
    overlaps: rep.overlaps,
    summary: rep.summary,
  });
  const a = JSON.stringify(py);
  const b = JSON.stringify(ts);
  if (a !== b) {
    console.log('py=' + a);
    console.log('ts=' + b);
    console.error('FAIL trends analyze 不一致');
    return 1;
  }
  console.log('OK trends analyze 对照通过（离线样本，不打外网）');
  return 0;
}

const self = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (self.toLowerCase() === invoked.toLowerCase()) process.exitCode = main();
