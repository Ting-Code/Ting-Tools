/**
 * 乐咕刷新板块估值缓存并写盘。
 *   npx tsx src/screen-pack/scripts/refresh-board-valuation.ts --asof 2026-12-04 --out D:\tmp\ting-board-val
 * 必须 --out（写到 <out>/etf_board_valuation_<asof>/），避免污染正式 cache。
 */
import { writeBoardValuationCache } from '../board-valuation-write.js';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    console.log('用法: refresh-board-valuation --asof YYYY-MM-DD --out <目录>');
    console.log('写出 csi300/star50/chinext_valuation.csv；通达信点位 + 乐咕 PE/PB。');
    return 0;
  }
  const asof = argValue(args, '--asof');
  const out = argValue(args, '--out');
  if (!asof || !out) {
    console.error('需要 --asof 与 --out');
    return 2;
  }
  const dir = await writeBoardValuationCache(asof, undefined, out);
  console.log(JSON.stringify({ asof, dir, source: 'typescript-legu-board-valuation' }));
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
