/** Screener pipeline（对齐 pipeline.py）。 */
import { readDayFile } from '../stock-data/tdx-day.js';
import { enrichRow } from './indicators.js';
import { getFilter } from './registry.js';
import './filters/index.js';
import { buildUniverse } from './universe.js';
import { loadMarketCapMapAsync } from './spot.js';
import { ensureProfit } from './filters/fundamental.js';

export function applyFilters(row: Record<string, unknown>, filterSpecs: Array<Record<string, unknown>>): boolean {
  for (const spec of filterSpecs) {
    if (spec.enabled === false) continue;
    const fid = String(spec.id);
    const params = (spec.params as Record<string, unknown>) || {};
    const fn = getFilter(fid);
    if (!fn(row, params)) return false;
  }
  return true;
}

async function processOne(
  item: Record<string, unknown>,
  maxBars: number,
  filterSpecs: Array<Record<string, unknown>>,
  needsProfit: boolean,
): Promise<Record<string, unknown> | null> {
  if (needsProfit) {
    await ensureProfit(String(item.code || ''));
  }
  const bars = readDayFile(String(item.path)).slice(-maxBars);
  if (!bars.length) return null;
  const feats = enrichRow(bars);
  if (!Object.keys(feats).length) return null;
  const row = { ...item, ...feats };
  if (!applyFilters(row, filterSpecs)) return null;
  return row;
}

export function rankRows(
  rows: Array<Record<string, unknown>>,
  by: string[],
  ascending: boolean[],
): Array<Record<string, unknown>> {
  if (!rows.length) return [];
  const cols = by.filter((c) => rows[0] && c in rows[0]);
  if (!cols.length) return [...rows];
  const asc = [...ascending];
  while (asc.length < cols.length) asc.push(false);
  return [...rows].sort((a, b) => {
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i]!;
      const av = a[c];
      const bv = b[c];
      const an = av == null || (typeof av === 'number' && Number.isNaN(av));
      const bn = bv == null || (typeof bv === 'number' && Number.isNaN(bv));
      if (an && bn) continue;
      if (an) return 1;
      if (bn) return -1;
      if (av === bv) continue;
      const cmp = (av as number) < (bv as number) ? -1 : 1;
      return asc[i] ? cmp : -cmp;
    }
    return 0;
  });
}

export async function runPipeline(
  cfg: Record<string, unknown>,
  opts: { workers?: number } = {},
): Promise<{ hits: Array<Record<string, unknown>>; meta: Record<string, unknown> }> {
  void opts.workers;
  const tdxCfg = (cfg.tdx as Record<string, unknown>) || {};
  const vipdoc = (tdxCfg.vipdoc as string) || undefined;
  const maxBars = Number(tdxCfg.max_bars ?? 120);
  const uniCfg = (cfg.universe as Record<string, unknown>) || {};
  const filterSpecs = (cfg.filters as Array<Record<string, unknown>>) || [];
  const rankCfg = (cfg.rank as Record<string, unknown>) || {};
  const outCfg = (cfg.output as Record<string, unknown>) || {};

  if (filterSpecs.some((f) => (f || {}).id === 'market_cap')) {
    await loadMarketCapMapAsync();
  }
  const needsProfit = filterSpecs.some((f) => (f || {}).id === 'profitable');

  const universe = buildUniverse(vipdoc, uniCfg);
  const hits: Array<Record<string, unknown>> = [];
  let errors = 0;
  for (const item of universe) {
    try {
      const row = await processOne(item, maxBars, filterSpecs, needsProfit);
      if (row) hits.push(row);
    } catch {
      errors++;
    }
  }
  const by = (rankCfg.by as string[]) || ['amount_yi'];
  const ascending = (rankCfg.ascending as boolean[]) || [false];
  let df = rankRows(hits, by, ascending);
  const top = outCfg.top;
  if (top != null) df = df.slice(0, Number(top));
  df = df.map((r) => {
    const copy = { ...r };
    delete copy.path;
    delete copy._bars;
    return copy;
  });
  const meta: Record<string, unknown> = {
    config_name: cfg.name,
    vipdoc: String(vipdoc || ''),
    universe_size: universe.length,
    hit_size_before_top: hits.length,
    hit_size: df.length,
    errors,
    filters: filterSpecs,
    rank: rankCfg,
    note: 'tech screener; fundamentals via analysis.py when needed',
  };
  if (df.length && df[0]!.date) {
    const dates = df.map((r) => String(r.date));
    const counts = new Map<string, number>();
    for (const d of dates) counts.set(d, (counts.get(d) ?? 0) + 1);
    meta.asof = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]![0];
  }
  return { hits: df, meta };
}
