import { getJson } from './httputil.js';
import type { HotItem } from './types.js';

const URL = 'https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/';
const HEADERS = { Referer: 'https://www.douyin.com/' };

export async function fetchDouyin(): Promise<HotItem[]> {
  const payload = (await getJson(URL, { headers: HEADERS })) as Record<string, unknown>;
  const code = payload.status_code;
  const rows = (payload.word_list as Record<string, unknown>[]) || [];
  if (code !== 0 && code != null && !rows.length) throw new Error(`douyin status_code=${code}`);
  if (!rows.length) throw new Error('douyin word_list empty');
  const items: HotItem[] = [];
  rows.forEach((row, i) => {
    const title = String(row.word || '').trim();
    if (!title) return;
    let heat: number | null = null;
    try {
      heat = row.hot_value != null ? Number(row.hot_value) : null;
      if (!Number.isFinite(heat as number)) heat = null;
    } catch {
      heat = null;
    }
    items.push({
      kind: 'topic',
      platform: 'douyin',
      title,
      rank: i + 1,
      heat,
      niche: '未标注',
      url: `https://www.douyin.com/search/${encodeURIComponent(title)}`,
      author: '',
      extra: { label: row.label },
    });
  });
  return items;
}
