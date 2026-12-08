/**
 * 跨平台热度聚合（对齐 tools/platform-trends/src/analyze.py + normalize.py）。
 * 纯计算：输入各平台已抓取的条目，不访问 B站/微博/抖音外网。
 */

export interface HotItem {
  kind: 'work' | 'topic';
  platform: 'bilibili' | 'weibo' | 'douyin' | string;
  title: string;
  rank?: number | null;
  heat?: number | null;
  niche?: string;
  url?: string;
  author?: string;
  extra?: Record<string, unknown> | null;
}

export interface FetchResult {
  platform: string;
  items: HotItem[];
  error?: string | null;
}

export interface TrendReport {
  results: FetchResult[];
  bilibili_niches: Array<Record<string, unknown>>;
  weibo_niches: Array<Record<string, unknown>>;
  overlaps: Array<Record<string, unknown>>;
  summary: Record<string, unknown>;
}

const PUNCT = /[\s#＃@【】[\]()（）·\-_｜|/.,，。!！?？:：;；"'“”‘’]+/gu;

function fold(text: string): string {
  return text.toLowerCase().replaceAll('ß', 'ss');
}

export function normTitle(title: unknown): string {
  return fold(String(title)).replace(PUNCT, '');
}

function chars(s: string): string[] {
  return [...s];
}

export function titlesOverlap(a: string, b: string): boolean {
  if (a === b) return true;
  const ca = chars(a);
  const cb = chars(b);
  if (ca.length >= 4 && (b.includes(a) || a.includes(b))) return true;
  const sa = new Set(ca);
  const sb = new Set(cb);
  if (!sa.size || !sb.size) return false;
  let inter = 0;
  for (const c of sa) if (sb.has(c)) inter++;
  const union = sa.size + sb.size - inter;
  if (union === 0) return false;
  const jaccard = inter / union;
  if (jaccard >= 0.72 && inter >= 3) return true;
  if (ca.length >= 3 && cb.length >= 3) {
    const grams = new Set<string>();
    for (let i = 0; i <= ca.length - 3; i++) grams.add(ca.slice(i, i + 3).join(''));
    for (let i = 0; i <= cb.length - 3; i++) {
      if (grams.has(cb.slice(i, i + 3).join(''))) return true;
    }
  }
  return false;
}

function pyFloat(v: unknown): number | null {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const t = v.trim();
    if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return Number(t);
    return null;
  }
  return null;
}

function bilibiliNiches(items: HotItem[]): Array<Record<string, unknown>> {
  const buckets = new Map<string, Record<string, unknown>>();
  for (const item of items) {
    const niche = item.niche || '未标注';
    let bucket = buckets.get(niche);
    if (!bucket) {
      bucket = { niche, works: 0, views: 0.0, likes: 0.0, samples: [] as string[] };
      buckets.set(niche, bucket);
    }
    bucket.works = (bucket.works as number) + 1;
    if (item.heat !== null && item.heat !== undefined) {
      bucket.views = (bucket.views as number) + item.heat;
    }
    const like = (item.extra ?? {}).like;
    if (like !== null && like !== undefined) {
      const f = pyFloat(like);
      if (f !== null) bucket.likes = (bucket.likes as number) + f;
    }
    const samples = bucket.samples as string[];
    if (samples.length < 3) samples.push(item.title);
  }
  const rows = [...buckets.values()];
  rows.sort((a, b) => {
    const dw = (b.works as number) - (a.works as number);
    if (dw !== 0) return dw;
    return (b.views as number) - (a.views as number);
  });
  return rows;
}

function countNiches(items: HotItem[]): Array<Record<string, unknown>> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const niche = item.niche || '未标注';
    if (niche === '未标注') continue;
    counts.set(niche, (counts.get(niche) ?? 0) + 1);
  }
  const rows = [...counts.entries()].map(([k, v]) => ({ niche: k, topics: v }));
  rows.sort((a, b) => b.topics - a.topics);
  return rows;
}

function overlaps(results: FetchResult[]): Array<Record<string, unknown>> {
  const pools = new Map<string, Array<[string, HotItem]>>();
  for (const result of results) {
    pools.set(result.platform, result.items.map((it) => [normTitle(it.title), it] as [string, HotItem]));
  }
  const platforms = [...pools.keys()];
  const found: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();
  for (let i = 0; i < platforms.length; i++) {
    const left = platforms[i]!;
    for (let j = i + 1; j < platforms.length; j++) {
      const right = platforms[j]!;
      for (const [n1, a] of pools.get(left)!) {
        if (chars(n1).length < 2) continue;
        for (const [n2, b] of pools.get(right)!) {
          if (chars(n2).length < 2) continue;
          if (!titlesOverlap(n1, n2)) continue;
          const key = JSON.stringify([left, right, n1, n2].sort());
          if (seen.has(key)) continue;
          seen.add(key);
          found.push({
            platforms: [left, right],
            titles: { [left]: a.title, [right]: b.title },
            ranks: { [left]: a.rank ?? null, [right]: b.rank ?? null },
          });
        }
      }
    }
  }
  const rankSum = (row: Record<string, unknown>) => {
    const ranks = row.ranks as Record<string, number | null>;
    return (row.platforms as string[]).reduce((s, p) => s + (ranks[p] || 999), 0);
  };
  found.sort((a, b) => rankSum(a) - rankSum(b));
  return found.slice(0, 30);
}

export function analyze(results: FetchResult[]): TrendReport {
  const byPlat = new Map(results.map((r) => [r.platform, r]));
  const bili = byPlat.get('bilibili');
  const weibo = byPlat.get('weibo');

  const biliNiches = bilibiliNiches(bili && !bili.error ? bili.items : []);
  const weiboNiches = countNiches(weibo && !weibo.error ? weibo.items : []);
  const ov = overlaps(results.filter((r) => !r.error && r.items.length));
  const platforms: Record<string, unknown> = {};
  for (const r of results) {
    platforms[r.platform] = { ok: r.error == null, count: r.items.length, error: r.error ?? null };
  }
  const summary = {
    platforms,
    ok_count: results.filter((r) => r.error == null).length,
    fail_count: results.filter((r) => r.error != null).length,
    total_items: results.reduce((s, r) => s + r.items.length, 0),
    top_bili_niche: biliNiches.length ? biliNiches[0]!.niche : null,
    overlap_count: ov.length,
  };
  return { results, bilibili_niches: biliNiches, weibo_niches: weiboNiches, overlaps: ov, summary };
}
