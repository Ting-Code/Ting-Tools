/**
 * 确认 loadGbbqCached 默认走 native，并与 parquet 行数/样本对齐。
 *   npx tsx src/stock-data/scripts/smoke-gbbq-source.ts
 */
import { clearGbbqCache, gbbqLoadSource, loadGbbqCached, loadGbbqFromParquet, loadXdxr } from '../gbbq.js';

function almost(a: number, b: number, eps = 1e-6): boolean {
  return Math.abs(a - b) <= eps;
}

async function main(): Promise<number> {
  clearGbbqCache();
  delete process.env.TDX_GBBQ_SOURCE;
  const nativeAll = await loadGbbqCached();
  const src = gbbqLoadSource();
  console.log(JSON.stringify({ defaultSource: src, nativeRows: nativeAll.length }));
  if (src !== 'native') {
    console.error('期望默认 native，实际', src);
    return 1;
  }
  clearGbbqCache();
  process.env.TDX_GBBQ_SOURCE = 'parquet';
  const pq = await loadGbbqFromParquet();
  console.log(JSON.stringify({ parquetRows: pq.length }));
  if (pq.length !== nativeAll.length) {
    console.error('行数不一致', nativeAll.length, pq.length);
    return 1;
  }
  clearGbbqCache();
  delete process.env.TDX_GBBQ_SOURCE;
  const x = await loadXdxr('600519', 1);
  console.log(JSON.stringify({ code: '600519', cat1: x.length, source: gbbqLoadSource(), sample: x.slice(0, 3) }));
  // spot-check a few fields vs parquet for 600519
  clearGbbqCache();
  process.env.TDX_GBBQ_SOURCE = 'parquet';
  const xp = await loadXdxr('600519', 1);
  if (x.length !== xp.length) {
    console.error('600519 cat1 长度不一致');
    return 1;
  }
  for (let i = 0; i < Math.min(x.length, 30); i++) {
    const a = x[i]!;
    const b = xp[i]!;
    if (
      a.date !== b.date ||
      a.category !== b.category ||
      !almost(a.fenhong, b.fenhong) ||
      !almost(a.songzhuangu, b.songzhuangu) ||
      !almost(a.peigu, b.peigu) ||
      !almost(a.peigujia, b.peigujia)
    ) {
      console.error('样本不一致', i, a, b);
      return 1;
    }
  }
  console.log(JSON.stringify({ ok: true, compared: Math.min(x.length, 30) }));
  return 0;
}

main().then((c) => {
  process.exitCode = c;
});
