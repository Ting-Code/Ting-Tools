/**
 * 全 A 股息率（TS）。默认只打印，不写仓库 cache；要落盘用 --out <csv 路径>。
 *   npx tsx src/stock-screener/scripts/div-yield.ts [--top 20] [--out D:\tmp\yield.csv]
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildDivYieldTable, divYieldCsv } from '../div-yield.js';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i >= 0) return args[i + 1];
  const eq = args.find((a) => a.startsWith(name + '='));
  return eq ? eq.slice(name.length + 1) : undefined;
}

function pyRound(v: number, digits: number): number {
  // 仅用于展示；对照以 CSV 为准
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const top = Number(argValue(args, '--top') ?? 20);
  const out = argValue(args, '--out');
  const { rows, asof } = await buildDivYieldTable();
  const payers = rows.filter((r) => r.dps > 0);
  console.log(`行情日 ${asof}  全 A ${rows.length}  有派息 ${payers.length}`);
  const show = rows.slice(0, Math.max(top, 0));
  if (show.length) {
    console.log(['code', 'name', 'close', 'dps', 'div_yield_pct'].join('\t'));
    for (const r of show) {
      const y = r.div_yield_pct == null ? '' : String(pyRound(r.div_yield_pct, 2));
      console.log([r.code, r.name, String(r.close), String(r.dps), y].join('\t'));
    }
  }
  if (out) {
    const { keys } = await buildDivYieldTable();
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, divYieldCsv(rows, keys), 'utf-8');
    console.log(path.resolve(out));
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
