/**
 * 乐咕 → cache/etf_board_valuation_<asof>/{csi300,star50,chinext}_valuation.csv
 * 对齐 tools/screen-pack/scripts/etf_valuation.py build_board_valuations。
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot, cacheRoot } from '../shared/paths.js';
import { fetchIndexDaily } from '../stock-data/market.js';
import {
  fetchIndexPeLg,
  fetchIndexPbLg,
  fetchMarketPeLg,
  fetchMarketPbLg,
} from './legu.js';

interface Spec {
  id: string;
  index: string;
  index_name: string;
  kind: 'index' | 'market';
  symbol: string;
}

const SPECS: Spec[] = [
  { id: 'csi300', index: 'sh000300', index_name: '沪深300', kind: 'index', symbol: '沪深300' },
  { id: 'star50', index: 'sh000688', index_name: '科创50', kind: 'market', symbol: '科创版' },
  { id: 'chinext', index: 'sz399006', index_name: '创业板指', kind: 'index', symbol: '创业板50' },
];

function quarterEndFor(dateIso: string): string {
  const y = Number(dateIso.slice(0, 4));
  const m = Number(dateIso.slice(5, 7));
  if (m <= 3) return `${y}-03-31`;
  if (m <= 6) return `${y}-06-30`;
  if (m <= 9) return `${y}-09-30`;
  return `${y}-12-31`;
}

function nextQuarterEnd(q: string): string {
  const y = Number(q.slice(0, 4));
  const m = Number(q.slice(5, 7));
  if (m === 3) return `${y}-06-30`;
  if (m === 6) return `${y}-09-30`;
  if (m === 9) return `${y}-12-31`;
  return `${y + 1}-03-31`;
}

function onOrBefore(series: Array<{ date: string; value: number }>, day: string): number | null {
  let hit: number | null = null;
  for (const r of series) {
    if (r.date <= day) hit = r.value;
    else break;
  }
  return hit;
}

export interface BoardValRow {
  date: string;
  quarter_end: string;
  price: number | null;
  pe: number | null;
  pb: number | null;
  incomplete: boolean;
}

export async function writeBoardValuationCache(
  asof: string,
  repoRoot = findRepoRoot(),
  outRoot?: string,
): Promise<string> {
  const dir = outRoot
    ? path.join(outRoot, `etf_board_valuation_${asof}`)
    : path.join(cacheRoot(repoRoot), `etf_board_valuation_${asof}`);
  fs.mkdirSync(dir, { recursive: true });

  for (const spec of SPECS) {
    const indexDaily = fetchIndexDaily(spec.index, { startDate: '2000-01-01' })
      .filter((b) => b.date <= asof)
      .map((b) => ({ date: b.date, value: b.close }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!indexDaily.length) throw new Error(`通达信没有 ${spec.index_name} 日线`);

    let peRows: Array<{ date: string; pe: number }>;
    let pbRows: Array<{ date: string; pb: number }>;
    if (spec.kind === 'index') {
      peRows = await fetchIndexPeLg(spec.symbol);
      pbRows = await fetchIndexPbLg(spec.symbol);
    } else {
      peRows = await fetchMarketPeLg(spec.symbol);
      pbRows = await fetchMarketPbLg(spec.symbol);
    }
    const pe = peRows
      .filter((r) => r.date <= asof)
      .map((r) => ({ date: r.date, value: r.pe }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    const pb = pbRows
      .filter((r) => r.date <= asof)
      .map((r) => ({ date: r.date, value: r.pb }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));

    const first = indexDaily[0]!.date;
    let cursor = `${first.slice(0, 4)}-03-31`;
    while (cursor < first) cursor = nextQuarterEnd(cursor);
    const currentEnd = quarterEndFor(asof);
    const rows: BoardValRow[] = [];
    while (cursor <= currentEnd) {
      if (cursor <= asof) {
        rows.push({
          date: cursor,
          quarter_end: cursor,
          price: onOrBefore(indexDaily, cursor),
          pe: onOrBefore(pe, cursor),
          pb: onOrBefore(pb, cursor),
          incomplete: false,
        });
      } else {
        rows.push({
          date: asof,
          quarter_end: cursor,
          price: onOrBefore(indexDaily, asof),
          pe: onOrBefore(pe, asof),
          pb: onOrBefore(pb, asof),
          incomplete: true,
        });
        break;
      }
      cursor = nextQuarterEnd(cursor);
    }
    const kept = rows.filter((r) => r.pe != null || r.pb != null || r.price != null);
    if (!kept.length) throw new Error(`没有 ${spec.id} 估值点`);
    const lines = ['date,quarter_end,price,pe,pb,incomplete'];
    for (const r of kept) {
      lines.push(
        [
          r.date,
          r.quarter_end,
          r.price ?? '',
          r.pe ?? '',
          r.pb ?? '',
          r.incomplete ? 'True' : 'False',
        ].join(','),
      );
    }
    fs.writeFileSync(path.join(dir, `${spec.id}_valuation.csv`), lines.join('\n') + '\n', 'utf8');
  }
  return dir;
}
