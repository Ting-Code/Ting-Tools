/**
 * 原生 gbbq 解密 vs parquet（Python 解密缓存）对照。
 *   npx tsx src/stock-data/scripts/compare-gbbq-native.ts
 */
import { loadGbbqNative } from '../gbbq-native.js';
import { loadGbbqFromParquet } from '../gbbq.js';
import { tdxGbbq } from '../paths.js';

function almost(a: number, b: number): boolean {
  if (!Number.isFinite(a) && !Number.isFinite(b)) return true;
  const d = Math.abs(a - b);
  return d <= 1e-4 || d <= 1e-5 * Math.max(Math.abs(a), Math.abs(b));
}

async function main(): Promise<number> {
  const src = tdxGbbq();
  console.log('gbbq src', src);
  const native = loadGbbqNative();
  const parquet = await loadGbbqFromParquet();
  console.log('native', native.length, 'parquet', parquet.length);

  const nSub = native.filter((r) => r.code === '600519' && r.category === 1);
  const pSub = parquet.filter((r) => r.code === '600519' && r.category === 1);
  const pMap = new Map(pSub.map((r) => [r.date, r]));
  let mism = 0;
  let compared = 0;
  for (const r of nSub) {
    const p = pMap.get(r.date);
    if (!p) continue;
    compared++;
    if (
      !almost(r.fenhong, p.fenhong) ||
      !almost(r.peigujia, p.peigujia) ||
      !almost(r.songzhuangu, p.songzhuangu) ||
      !almost(r.peigu, p.peigu)
    ) {
      mism++;
      if (mism <= 5) console.error('mismatch', r.date, r.fenhong, p.fenhong);
    }
  }

  const lenRatio = native.length / Math.max(parquet.length, 1);
  const lenOk = lenRatio > 0.9 && lenRatio < 1.15;

  console.log(
    JSON.stringify({
      native_rows: native.length,
      parquet_rows: parquet.length,
      sample_600519_cat1: { compared, mismatches: mism, native: nSub.length, parquet: pSub.length },
      len_ok: lenOk,
    }),
  );
  return mism === 0 && compared > 0 && lenOk ? 0 : 1;
}

main().then((c) => {
  process.exitCode = c;
});
