import fs from 'node:fs';
import { parquetReadObjects, asyncBufferFromFile } from 'hyparquet';
import { code6 } from './codes.js';
import { gbbqParquetPath, tdxGbbq } from './paths.js';
import type { XdxrEvent } from './types.js';

function toNum(v: unknown): number {
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'number') return v;
  if (v == null) return 0;
  return Number(v);
}

function toDateIso(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // parquet timestamps are UTC midnight; use UTC Y-M-D to match Python calendar date
    return v.toISOString().slice(0, 10);
  }
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  if (typeof v === 'number' || typeof v === 'bigint') {
    const s = String(v);
    if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  return null;
}

let cached: XdxrEvent[] | null = null;

/**
 * 读取 Python 已解密的 gbbq.parquet（tools/stock-data/cache/tdx/）。
 *
 * 默认仍读 parquet。原生解密见 gbbq-native.ts（pytdx 同款密钥）；对照通过后可切换。
 * 官方口径不变；不要删 Python load_gbbq。
 */
export async function loadGbbqFromParquet(parquetPath?: string): Promise<XdxrEvent[]> {
  const p = parquetPath ?? gbbqParquetPath();
  if (!fs.existsSync(p)) {
    const src = tdxGbbq();
    throw new Error(
      `找不到 gbbq.parquet: ${p}。请先用 Python 跑一次 load_gbbq() 生成解密缓存` +
        (src ? `（源文件存在: ${src}）` : ''),
    );
  }
  const file = await asyncBufferFromFile(p);
  const rows = await parquetReadObjects({ file });
  const out: XdxrEvent[] = [];
  for (const r of rows) {
    const date = toDateIso((r as any).date);
    const code = String((r as any).code ?? '').padStart(6, '0');
    if (!date || !/^\d{6}$/.test(code)) continue;
    out.push({
      market: toNum((r as any).market),
      code,
      date,
      category: toNum((r as any).category),
      fenhong: toNum((r as any).fenhong),
      peigujia: toNum((r as any).peigujia),
      songzhuangu: toNum((r as any).songzhuangu),
      peigu: toNum((r as any).peigu),
    });
  }
  return out;
}

export async function loadGbbqCached(): Promise<XdxrEvent[]> {
  if (cached) return cached;
  cached = await loadGbbqFromParquet();
  return cached;
}

export async function loadXdxr(code: string, category: number | null = 1): Promise<XdxrEvent[]> {
  const digits = code6(code);
  const all = await loadGbbqCached();
  let sub = all.filter((r) => r.code === digits);
  if (category != null) sub = sub.filter((r) => r.category === category);
  return sub.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function clearGbbqCache(): void {
  cached = null;
}
