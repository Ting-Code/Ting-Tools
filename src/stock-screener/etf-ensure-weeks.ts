/**
 * 补交易所周份额 JSON（对齐 etf_share._ensure_weeks / _fetch_week）。
 * 写出 cache/etf_holdings_src/weeks/YYYYMMDD.json；深市仍走 szse 分段 CSV（本函数只管沪市周包 + caps）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '../shared/paths.js';
import { fetchBoardCaps, fetchSseEtfShares, yyyymmdd } from '../stock-data/holdings.js';
import { HISTORY_START } from './etf-share-offline.js';

function holdingsSrc(repoRoot = findRepoRoot()): string {
  return path.join(repoRoot, 'cache', 'etf_holdings_src');
}

function weekPath(day: string, repoRoot = findRepoRoot()): string {
  return path.join(holdingsSrc(repoRoot), 'weeks', `${yyyymmdd(day)}.json`);
}

function stampIso(day: string): string {
  const d = yyyymmdd(day);
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
}

export function weekNeedsCodes(
  day: string,
  shCodes: string[],
  needCaps = true,
  repoRoot = findRepoRoot(),
): boolean {
  const p = weekPath(day, repoRoot);
  if (!fs.existsSync(p)) return true;
  const payload = JSON.parse(fs.readFileSync(p, 'utf8')) as {
    shares?: Record<string, number | null>;
    caps?: Record<string, number> | null;
  };
  const shares = payload.shares || {};
  if (shCodes.some((c) => !(c in shares))) return true;
  return Boolean(needCaps && !payload.caps && stampIso(day) >= HISTORY_START);
}

async function fetchWeek(
  day: string,
  shCodes: string[],
  needCaps: boolean,
  repoRoot: string,
): Promise<void> {
  const p = weekPath(day, repoRoot);
  const dayIso = stampIso(day);

  if (fs.existsSync(p)) {
    const payload = JSON.parse(fs.readFileSync(p, 'utf8')) as {
      shares?: Record<string, number | null>;
      caps?: Record<string, number> | null;
    };
    const sharesMap = { ...(payload.shares || {}) };
    const missing = shCodes.filter((c) => !(c in sharesMap));
    if (!missing.length) {
      if (needCaps && !payload.caps && dayIso >= HISTORY_START) {
        try {
          const caps = await fetchBoardCaps(day);
          if (caps) {
            payload.caps = caps;
            fs.writeFileSync(p, JSON.stringify(payload), 'utf8');
          }
        } catch (exc) {
          console.error(`跳过总市值 ${yyyymmdd(day)} ${exc}`);
        }
      }
      return;
    }
    try {
      const fresh = await fetchSseEtfShares(day);
      const byCode = new Map(fresh.map((r) => [r.code, r.shares]));
      for (const code of missing) {
        const value = byCode.get(code);
        sharesMap[code] = value != null && Number.isFinite(value) ? value : null;
      }
      payload.shares = sharesMap;
      fs.writeFileSync(p, JSON.stringify(payload), 'utf8');
    } catch (exc) {
      console.error(`跳过 ${yyyymmdd(day)} ${exc}`);
    }
    return;
  }

  let lastError = 'empty';
  let shares: Awaited<ReturnType<typeof fetchSseEtfShares>> | null = null;
  let caps: Record<string, number> | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (!shares) shares = await fetchSseEtfShares(day);
      if (needCaps && !caps && dayIso >= HISTORY_START) {
        caps = await fetchBoardCaps(day);
      }
    } catch (exc) {
      lastError = String(exc);
      continue;
    }
    if (shares && (!needCaps || caps || dayIso < HISTORY_START)) break;
  }
  if (!shares) {
    console.error(`跳过 ${yyyymmdd(day)} ${lastError}`);
    return;
  }
  const table = new Map(shares.map((r) => [r.code, r.shares]));
  const kept: Record<string, number | null> = {};
  for (const code of shCodes) {
    const v = table.get(code);
    kept[code] = v != null && Number.isFinite(v) ? v : null;
  }
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify({ shares: kept, caps }), 'utf8');
}

async function mapPool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let i = 0;
  let done = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx]!);
      done++;
      if (done % 40 === 0 || done === items.length) {
        console.log(`  ${done}/${items.length}`);
      }
    }
  });
  await Promise.all(workers);
}

/** 对缺失交易日补沪市 ETF 周份额（及 2022+ 板块 caps）。 */
export async function ensureWeeks(
  dates: string[],
  shCodes: string[],
  opts: { needCaps?: boolean; repoRoot?: string; concurrency?: number } = {},
): Promise<number> {
  const needCaps = opts.needCaps ?? true;
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const concurrency = opts.concurrency ?? 8;
  const missing = dates.filter((d) => weekNeedsCodes(d, shCodes, needCaps, repoRoot));
  if (!missing.length) return 0;
  console.log(`补交易所周数据 ${missing.length} 天`);
  await mapPool(missing, concurrency, (day) => fetchWeek(day, shCodes, needCaps, repoRoot));
  return missing.length;
}
