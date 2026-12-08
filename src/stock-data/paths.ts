import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findRepoRoot } from '../shared/paths.js';

/** tools/stock-data */
export function stockDataToolRoot(repoRoot: string = findRepoRoot()): string {
  return path.join(repoRoot, 'tools', 'stock-data');
}

/** 财报/gbbq 解密缓存；可用 STOCK_DATA_CACHE 覆盖。 */
export function stockDataCache(repoRoot: string = findRepoRoot()): string {
  const override = process.env.STOCK_DATA_CACHE;
  if (override) return path.resolve(override);
  return path.join(stockDataToolRoot(repoRoot), 'cache');
}

function hasVipdoc(dir: string): boolean {
  try {
    return fs.statSync(path.join(dir, 'vipdoc')).isDirectory();
  } catch {
    return false;
  }
}

/** 通达信安装根：TDX_DIR → D:/app/tdx → C:/new_tdx → D:/new_tdx → ~/tdx */
export function tdxRoot(): string | null {
  const candidates: string[] = [];
  if (process.env.TDX_DIR) candidates.push(process.env.TDX_DIR);
  candidates.push('D:/app/tdx', 'C:/new_tdx', 'D:/new_tdx', path.join(os.homedir(), 'tdx'));
  for (const c of candidates) {
    const resolved = path.resolve(c);
    if (hasVipdoc(resolved)) return resolved;
  }
  return null;
}

export function tdxVipdoc(): string | null {
  if (process.env.TDX_VIPDOC) {
    const p = path.resolve(process.env.TDX_VIPDOC);
    try {
      if (fs.statSync(p).isDirectory()) return p;
    } catch {
      /* ignore */
    }
  }
  const root = tdxRoot();
  return root ? path.join(root, 'vipdoc') : null;
}

export function tdxGbbq(): string | null {
  if (process.env.TDX_GBBQ) {
    const p = path.resolve(process.env.TDX_GBBQ);
    try {
      if (fs.statSync(p).isFile()) return p;
    } catch {
      /* ignore */
    }
  }
  const root = tdxRoot();
  if (!root) return null;
  const p = path.join(root, 'T0002', 'hq_cache', 'gbbq');
  try {
    return fs.statSync(p).isFile() ? p : null;
  } catch {
    return null;
  }
}

export function gbbqParquetPath(repoRoot: string = findRepoRoot()): string {
  return path.join(stockDataCache(repoRoot), 'tdx', 'gbbq.parquet');
}
