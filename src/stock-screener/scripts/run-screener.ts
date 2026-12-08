/**
 * 技术面筛选（TS）。
 *   npx tsx src/stock-screener/scripts/run-screener.ts --config <yaml|json> [--out D:\tmp\...] [--list-filters]
 *   默认不写 cache/；传 --out 或 --write-cache 才落盘（避免污染正式 cache）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { knownFilters } from '../registry.js';
import { runPipeline } from '../pipeline.js';
import '../filters/index.js';
import { findRepoRoot } from '../../shared/paths.js';
import { loadConfigText } from '../../shared/yaml-lite.js';
import { writeRun } from '../cache-io.js';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i >= 0) return args[i + 1];
  const eq = args.find((a) => a.startsWith(name + '='));
  return eq ? eq.slice(name.length + 1) : undefined;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('--list-filters')) {
    console.log(knownFilters().join('\n'));
    return 0;
  }
  const cfgArg = argValue(args, '--config');
  if (!cfgArg) {
    console.error('需要 --config <yaml|json>');
    return 2;
  }
  const repo = findRepoRoot();
  let cfgPath = path.resolve(cfgArg);
  if (!fs.existsSync(cfgPath)) cfgPath = path.join(repo, 'tools', 'stock-screener', cfgArg);
  if (!fs.existsSync(cfgPath)) cfgPath = path.join(repo, cfgArg);
  if (!fs.existsSync(cfgPath)) {
    console.error('找不到配置：' + cfgArg);
    return 1;
  }
  const text = fs.readFileSync(cfgPath, 'utf-8');
  const cfg = loadConfigText(text, cfgPath);
  const vipdoc = argValue(args, '--vipdoc');
  if (vipdoc) {
    cfg.tdx = { ...(cfg.tdx as object), vipdoc };
  }
  const workers = Number(argValue(args, '--workers') ?? 8);
  const filterIds = ((cfg.filters as unknown[]) || []).map((f: any) => (typeof f === 'string' ? f : f.id));
  console.log('config=' + cfg.name + ' filters=' + JSON.stringify(filterIds));
  const { hits, meta } = await runPipeline(cfg, { workers });
  console.log('universe=' + meta.universe_size + ' hits=' + meta.hit_size + ' errors=' + meta.errors);
  const out = argValue(args, '--out');
  const writeCache = args.includes('--write-cache');
  if (out || writeCache) {
    const dest = writeRun(String(cfg.name || 'run'), hits, { ...meta, config_file: cfgPath }, {
      asof: (meta.asof as string) || null,
      repoRoot: repo,
      outDir: out || undefined,
    });
    console.log('wrote ' + dest);
  } else {
    for (const r of hits.slice(0, 15)) {
      console.log([r.code, r.name, r.board, r.close, r.pct_chg_5d, r.amount_yi, r.date].join('\t'));
    }
  }
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
