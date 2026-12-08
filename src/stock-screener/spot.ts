/** 总市值快照：只读 tools/stock-data/cache/em_spot/a_spot_YYYY-MM-DD.parquet，不请求 AkShare。 */
import fs from 'node:fs';
import path from 'node:path';
import { parquetReadObjects, asyncBufferFromFile } from 'hyparquet';
import { stockDataCache } from '../stock-data/paths.js';
import { findRepoRoot } from '../shared/paths.js';

let cached: Map<string, number> | null = null;

function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function spotCachePath(day = todayIso(), repoRoot = findRepoRoot()): string {
  return path.join(stockDataCache(repoRoot), 'em_spot', `a_spot_${day}.parquet`);
}

/** 同步包装：若已缓存则返回；首次调用需先 await loadMarketCapMapAsync。 */
export function loadMarketCapMap(): Map<string, number> {
  if (cached) return cached;
  throw new Error('市值缓存未加载：请先 await loadMarketCapMapAsync()，或确认 em_spot 当日 parquet 存在');
}

export async function loadMarketCapMapAsync(opts: { refreshDay?: string; repoRoot?: string } = {}): Promise<Map<string, number>> {
  if (cached) return cached;
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const cacheDir = path.join(stockDataCache(repoRoot), 'em_spot');
  let p = spotCachePath(opts.refreshDay ?? todayIso(), repoRoot);
  if (!fs.existsSync(p) && fs.existsSync(cacheDir)) {
    const files = fs.readdirSync(cacheDir).filter((f) => f.startsWith('a_spot_') && f.endsWith('.parquet')).sort();
    if (files.length) p = path.join(cacheDir, files[files.length - 1]!);
  }
  if (!fs.existsSync(p)) {
    throw new Error(`找不到市值缓存 ${p}；请先用 Python spot 拉一次（会写 em_spot），TS 不打外网`);
  }
  const file = await asyncBufferFromFile(p);
  const rows = (await parquetReadObjects({ file })) as Array<{ code: unknown; market_cap: unknown }>;
  cached = new Map();
  for (const r of rows) {
    const code = String(r.code).padStart(6, '0').slice(-6);
    const cap = Number(r.market_cap);
    if (Number.isFinite(cap)) cached.set(code, cap);
  }
  return cached;
}

export function clearMarketCapCache(): void {
  cached = null;
}
