/** 对齐 fetch_bilibili.py */
import { getJson } from './httputil.js';
import type { HotItem } from './types.js';

const POPULAR = 'https://api.bilibili.com/x/web-interface/popular';
const RANKING = 'https://api.bilibili.com/x/web-interface/ranking/v2';
const HEADERS = { Referer: 'https://www.bilibili.com' };

function toFloat(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function work(row: Record<string, unknown>, source: string): HotItem {
  const stat = (row.stat as Record<string, unknown>) || {};
  const owner = (row.owner as Record<string, unknown>) || {};
  const bvid = String(row.bvid || '');
  const aid = row.aid;
  return {
    kind: 'work',
    platform: 'bilibili',
    title: String(row.title || '').trim() || '未命名',
    rank: null,
    heat: toFloat(stat.view),
    niche: String(row.tname || '').trim() || '未标注',
    url: bvid ? `https://www.bilibili.com/video/${bvid}` : '',
    author: String(owner.name || '').trim(),
    extra: {
      source,
      bvid,
      aid,
      like: stat.like,
      coin: stat.coin,
      share: stat.share,
      reply: stat.reply,
    },
  };
}

async function popular(ps: number): Promise<HotItem[]> {
  const payload = (await getJson(POPULAR, { headers: HEADERS, params: { ps, pn: 1 } })) as Record<string, unknown>;
  if (payload.code !== 0) throw new Error(`bilibili popular code=${payload.code} ${payload.message}`);
  const list = ((payload.data as Record<string, unknown>)?.list as Record<string, unknown>[]) || [];
  return list.map((row) => work(row, 'popular'));
}

async function ranking(limit: number): Promise<HotItem[]> {
  const payload = (await getJson(RANKING, { headers: HEADERS, params: { rid: 0, type: 'all' } })) as Record<string, unknown>;
  if (payload.code !== 0) throw new Error(`bilibili ranking code=${payload.code} ${payload.message}`);
  const list = (((payload.data as Record<string, unknown>)?.list as Record<string, unknown>[]) || []).slice(0, limit);
  return list.map((row) => work(row, 'ranking'));
}

export async function fetchBilibili(opts: { popularPs?: number; rankingLimit?: number } = {}): Promise<HotItem[]> {
  const popularPs = opts.popularPs ?? 50;
  const rankingLimit = opts.rankingLimit ?? 50;
  const pop = await popular(popularPs);
  const rank = await ranking(rankingLimit);
  const byKey = new Map<string, HotItem>();
  const ordered: HotItem[] = [];
  for (const item of [...rank, ...pop]) {
    const key = String(item.extra?.bvid || item.title);
    if (byKey.has(key)) continue;
    byKey.set(key, item);
    ordered.push(item);
  }
  ordered.forEach((item, i) => {
    item.rank = i + 1;
  });
  return ordered;
}
