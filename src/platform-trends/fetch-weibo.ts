import { getJson } from './httputil.js';
import type { HotItem } from './types.js';

const HOT_SEARCH = 'https://weibo.com/ajax/side/hotSearch';
const HOT_BAND = 'https://weibo.com/ajax/statuses/hot_band';
const HEADERS = { Referer: 'https://weibo.com' };

function toFloat(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function titleOf(row: Record<string, unknown>): string {
  return String(row.word || row.note || '').trim();
}

function topic(row: Record<string, unknown>, fallbackRank: number): HotItem {
  const title = titleOf(row);
  let rank: number = fallbackRank;
  try {
    rank = row.realpos != null ? Number(row.realpos) : fallbackRank;
    if (!Number.isFinite(rank)) rank = fallbackRank;
  } catch {
    rank = fallbackRank;
  }
  return {
    kind: 'topic',
    platform: 'weibo',
    title,
    rank,
    heat: toFloat(row.num != null ? row.num : row.raw_hot),
    niche: String(row.category || '').trim() || '未标注',
    url: `https://s.weibo.com/weibo?q=${encodeURIComponent(title)}`,
    author: '',
    extra: { label: row.label_name || row.icon_desc || '' },
  };
}

async function fromHotSearch(): Promise<HotItem[]> {
  const payload = (await getJson(HOT_SEARCH, { headers: HEADERS })) as Record<string, unknown>;
  if (!payload.ok) throw new Error(`weibo hotSearch ok=${payload.ok}`);
  const rows = ((payload.data as Record<string, unknown>)?.realtime as Record<string, unknown>[]) || [];
  if (!rows.length) throw new Error('weibo hotSearch empty');
  return rows.map((row, i) => topic(row, i + 1)).filter((x) => x.title);
}

async function fromHotBand(): Promise<HotItem[]> {
  const payload = (await getJson(HOT_BAND, { headers: HEADERS })) as Record<string, unknown>;
  if (!payload.ok) throw new Error(`weibo hot_band ok=${payload.ok}`);
  const rows = ((payload.data as Record<string, unknown>)?.band_list as Record<string, unknown>[]) || [];
  if (!rows.length) throw new Error('weibo hot_band empty');
  return rows.map((row, i) => topic(row, i + 1)).filter((x) => x.title);
}

export async function fetchWeibo(): Promise<HotItem[]> {
  try {
    return await fromHotSearch();
  } catch {
    return await fromHotBand();
  }
}
