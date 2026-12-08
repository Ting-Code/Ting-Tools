/**
 * 头部 ETF 持有规模（离线）：只用 cache/etf_holdings_src + 通达信日线，不打交易所外网。
 * 对齐 etf_share.build_etf_market_share 语义；缺周缓存的日期跳过。
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '../shared/paths.js';
import { fetchDaily, fetchIndexDaily } from '../stock-data/market.js';
import { loadSecurityNames } from '../stock-data/names.js';
import { selectHeads, PRICE_SCALE, HEAD_RATIO, HEAD_LIMIT } from './etf-heads.js';
import type { EtfGroup, EtfWeeklyRow, EtfMember, EtfAnomalyPoint } from './etf-page.js';

export { HEAD_RATIO, HEAD_LIMIT, PRICE_SCALE };

export const HISTORY_START = '2022-01-01';
export const ANOMALY_START = '2013-01-01';

export const GROUPS = [
  {
    id: 'csi300',
    label: '沪深300',
    token: '沪深300ETF',
    index: 'sh000300',
    index_name: '沪深300',
    board: 'all',
    market_name: '全A',
  },
  {
    id: 'star50',
    label: '科创50',
    token: '科创50ETF',
    index: 'sh000688',
    index_name: '科创50',
    board: 'star',
    market_name: '科创板',
  },
  {
    id: 'chinext',
    label: '创业板',
    token: '创业板ETF',
    index: 'sz399006',
    index_name: '创业板指',
    board: 'chinext',
    market_name: '创业板',
  },
] as const;

const RULES = [
  { id: 'csi300', index: 'sh000300', sina: 'sh000300', total: 40, each: 5, sync: 3 },
  { id: 'star50', index: 'sh000688', sina: 'sh000688', total: 40, each: 5, sync: 2 },
  { id: 'chinext', index: 'sz399006', sina: 'sz399006', total: 20, each: 2, sync: 2 },
] as const;

function holdingsSrc(repoRoot = findRepoRoot()): string {
  return path.join(repoRoot, 'cache', 'etf_holdings_src');
}

function isSh(code: string): boolean {
  return code.startsWith('5') || code.startsWith('6');
}

function stamp(day: string): string {
  return day.replace(/-/g, '');
}

function weekEndFriday(dateIso: string): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  const dow = d.getUTCDay(); // 0 Sun .. 5 Fri 6 Sat
  const add = (5 - dow + 7) % 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}


function dayDiff(a: string, b: string): number {
  const ms = Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`);
  return Math.round(ms / 86400000);
}

export interface OhlcBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export function weeklyOhlc(daily: Array<{ date: string; open: number; high: number; low: number; close: number }>): OhlcBar[] {
  const sorted = [...daily].sort((a, b) => (a.date < b.date ? -1 : 1));
  const groups = new Map<string, typeof sorted>();
  for (const bar of sorted) {
    const key = weekEndFriday(bar.date);
    const g = groups.get(key) ?? [];
    g.push(bar);
    groups.set(key, g);
  }
  const keys = [...groups.keys()].sort();
  const out: OhlcBar[] = [];
  for (const key of keys) {
    const g = groups.get(key)!;
    out.push({
      date: g[g.length - 1]!.date,
      open: g[0]!.open,
      high: Math.max(...g.map((x) => x.high)),
      low: Math.min(...g.map((x) => x.low)),
      close: g[g.length - 1]!.close,
    });
  }
  return out;
}

function loadWeek(day: string, repoRoot = findRepoRoot()): { shares: Record<string, number | null>; caps: Record<string, number> | null } | null {
  const p = path.join(holdingsSrc(repoRoot), 'weeks', `${stamp(day)}.json`);
  if (!fs.existsSync(p)) return null;
  const payload = JSON.parse(fs.readFileSync(p, 'utf8')) as {
    shares?: Record<string, number | null>;
    caps?: Record<string, number> | null;
  };
  if (!('caps' in payload)) return null;
  return { shares: payload.shares ?? {}, caps: payload.caps ?? null };
}

function loadSzseLookup(repoRoot = findRepoRoot()): Map<string, number> {
  const folder = path.join(holdingsSrc(repoRoot), 'szse');
  const out = new Map<string, number>();
  if (!fs.existsSync(folder)) return out;
  const files = fs.readdirSync(folder).filter((f) => f.endsWith('.csv')).sort();
  for (const f of files) {
    const text = fs.readFileSync(path.join(folder, f), 'utf8');
    const lines = text.split(/\r?\n/);
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]!.trim();
      if (!line) continue;
      const [date, code, shares] = line.split(',');
      if (!date || !code) continue;
      const n = Number(shares);
      if (!Number.isFinite(n)) continue;
      out.set(`${date.slice(0, 10)}|${code.padStart(6, '0')}`, n);
    }
  }
  return out;
}

function longIndexDaily(indexCode: string, sinaSymbol: string, repoRoot = findRepoRoot()): OhlcBar[] {
  const local = fetchIndexDaily(indexCode, { startDate: '1990-01-01' });
  const start = ANOMALY_START;
  let rows = local
    .filter((b) => b.date >= start)
    .map((b) => ({ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close }));
  const first = rows[0]?.date;
  if (first && first <= start) return rows;
  const earlyPath = path.join(holdingsSrc(repoRoot), `${sinaSymbol}_before_tdx.csv`);
  if (!fs.existsSync(earlyPath)) return rows;
  const text = fs.readFileSync(earlyPath, 'utf8');
  const early: OhlcBar[] = [];
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const parts = line.split(',');
    const date = parts[0]!.slice(0, 10);
    if (date >= (first ?? '9999')) continue;
    if (date < start) continue;
    early.push({
      date,
      open: Number(parts[1]),
      high: Number(parts[2]),
      low: Number(parts[3]),
      close: Number(parts[4]),
    });
  }
  const byDate = new Map<string, OhlcBar>();
  for (const r of early) byDate.set(r.date, r);
  for (const r of rows) byDate.set(r.date, r);
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

async function etfBars(code: string): Promise<Map<string, number> | null> {
  try {
    const bars = await fetchDaily(code, { startDate: '2013-01-01', adjust: 'bfq' });
    if (!bars.length) return null;
    const m = new Map<string, number>();
    for (const b of bars) m.set(b.date, b.close / PRICE_SCALE);
    return m;
  } catch {
    return null;
  }
}

function flowSummary(weekly: EtfWeeklyRow[]): { text: string; peak_date: string; trough_date: string; now_shares_yi: number; added_since_trough_pct: number } {
  if (!weekly.length) {
    return { text: '', peak_date: '', trough_date: '', now_shares_yi: 0, added_since_trough_pct: 0 };
  }
  let peakAt = 0;
  for (let i = 1; i < weekly.length; i++) {
    if (weekly[i]!.shares > weekly[peakAt]!.shares) peakAt = i;
  }
  let troughAt = peakAt;
  for (let i = peakAt; i < weekly.length; i++) {
    if (weekly[i]!.shares < weekly[troughAt]!.shares) troughAt = i;
  }
  const now = weekly[weekly.length - 1]!;
  const peak = weekly[peakAt]!;
  const trough = weekly[troughAt]!;
  const nowShares = now.shares;
  const added = nowShares - trough.shares;
  const addedPct = nowShares ? (added / nowShares) * 100 : 0;
  const yi = (v: number) => `${(v / 1e8).toFixed(0)}`;
  const day = (row: EtfWeeklyRow) => row.date.slice(0, 10);
  let text: string;
  if (troughAt === weekly.length - 1 && peakAt < troughAt) {
    text = `份额高点在 ${day(peak)}（${yi(peak.shares)} 亿份），之后净赎回，当前 ${yi(nowShares)} 亿份。`;
  } else if (troughAt === peakAt) {
    const first = weekly[0]!;
    text = `份额从 ${day(first)} 的 ${yi(first.shares)} 亿份增加到当前 ${yi(nowShares)} 亿份。`;
  } else {
    text =
      `份额高点 ${day(peak)} ${yi(peak.shares)} 亿份，` +
      `之后低点 ${day(trough)} ${yi(trough.shares)} 亿份，` +
      `低点至今净申购 ${yi(added)} 亿份，占当前 ${yi(nowShares)} 亿份的 ${addedPct.toFixed(0)}%。`;
  }
  return {
    text: '按当周头部合计。' + text,
    peak_date: day(peak),
    trough_date: day(trough),
    now_shares_yi: Math.round((nowShares / 1e8) * 100) / 100,
    added_since_trough_pct: Math.round(addedPct * 100) / 100,
  };
}

function csiAnomaly(
  pathRows: Array<{ date: string; close: number; held: Record<string, number>; heads: string[] }>,
  totalMin: number,
  eachMin: number,
  syncMin: number,
): EtfAnomalyPoint[] {
  const out: EtfAnomalyPoint[] = [];
  let prev: Record<string, number> | null = null;
  let prevClose: number | null = null;
  let prevDate: string | null = null;
  for (const row of pathRows) {
    const held = row.held;
    const close = row.close;
    if (prev != null && prevClose) {
      if (dayDiff(row.date, prevDate!) > 12) {
        prev = held;
        prevClose = close;
        prevDate = row.date;
        continue;
      }
      const deltas: Record<string, number> = {};
      const wanted = row.heads;
      for (const code of wanted) {
        if (code in held && code in prev) deltas[code] = (held[code]! - prev[code]!) / 1e8;
      }
      const total = Object.values(deltas).reduce((a, b) => a + b, 0);
      const buySync = Object.values(deltas).filter((v) => v > eachMin).length;
      const sellSync = Object.values(deltas).filter((v) => v < -eachMin).length;
      const sync = total < 0 ? sellSync : buySync;
      const ret = close / prevClose - 1;
      let kind: string;
      if (buySync >= syncMin && total >= totalMin && ret < 0) kind = 'counter';
      else if (buySync >= syncMin && total >= totalMin) kind = 'syncup';
      else if (total <= -totalMin) kind = 'sell';
      else if (total > 0 && ret >= 0) kind = 'chase';
      else kind = 'other';
      out.push({
        date: row.date.slice(0, 10),
        close: Math.round(close * 100) / 100,
        total: Math.round(total * 100) / 100,
        sync,
        ret: Math.round(ret * 10000) / 100,
        kind,
      });
    }
    prev = held;
    prevClose = close;
    prevDate = row.date;
  }
  return out;
}

/**
 * 离线构建三组头部 ETF 周序列。缺 week JSON / 缺行情的周跳过；不请求外网补份额。
 */
export async function buildEtfMarketShareOffline(repoRoot = findRepoRoot()): Promise<EtfGroup[]> {
  const names = loadSecurityNames();
  const indexDaily = fetchIndexDaily('sh000300', { startDate: '2020-01-01' });
  if (!indexDaily.length) throw new Error('无沪深300日线，无法确定 asof');
  const asof = indexDaily[indexDaily.length - 1]!.date;

  type Cand = { group: string; code: string; name: string; px: Map<string, number> };
  const selected: Array<{ spec: (typeof GROUPS)[number]; rows: Cand[] }> = [];
  const shCodes = new Set<string>();
  const szCodes = new Set<string>(); // filled for parity/debug

  for (const spec of GROUPS) {
    const rows: Cand[] = [];
    for (const [code, name] of names) {
      if (!name.includes(spec.token)) continue;
      const px = await etfBars(code);
      if (!px) continue;
      rows.push({ group: spec.id, code, name, px });
      (isSh(code) ? shCodes : szCodes).add(code);
    }
    if (!rows.length) throw new Error(`没有选中 ${spec.token}`);
    selected.push({ spec, rows });
  }

  void shCodes; void szCodes;
  const ohlcById = new Map<string, OhlcBar[]>();
  const allDates = new Set<string>();
  for (const rule of RULES) {
    const ohlc = weeklyOhlc(longIndexDaily(rule.index, rule.sina, repoRoot));
    ohlcById.set(rule.id, ohlc);
    for (const b of ohlc) allDates.add(b.date);
  }
  const sortedDates = [...allDates].sort();
  const szLookup = loadSzseLookup(repoRoot);

  const shLookup = new Map<string, number>();
  const capsByDay = new Map<string, Record<string, number>>();
  for (const day of sortedDates) {
    const payload = loadWeek(day, repoRoot);
    if (!payload) continue;
    for (const [code, value] of Object.entries(payload.shares)) {
      if (value != null) shLookup.set(`${day}|${code}`, Number(value));
    }
    if (payload.caps) capsByDay.set(day, payload.caps);
  }

  const groups: EtfGroup[] = [];
  for (const { spec, rows: candidates } of selected) {
    const rule = RULES.find((r) => r.id === spec.id)!;
    const ohlc = ohlcById.get(spec.id)!;
    const weekly: EtfWeeklyRow[] = [];
    const anomalyPath: Array<{ date: string; close: number; held: Record<string, number>; heads: string[] }> = [];
    let lastHeads: Array<{ code: string; name: string; shares: number; aum: number }> = [];

    for (const bar of ohlc) {
      const day = bar.date;
      const ranked: Array<{ code: string; name: string; shares: number; aum: number }> = [];
      const held: Record<string, number> = {};
      for (const item of candidates) {
        const shares = isSh(item.code)
          ? shLookup.get(`${day}|${item.code}`)
          : szLookup.get(`${day}|${item.code}`);
        const px = item.px.get(day);
        if (shares == null || px == null || !Number.isFinite(px)) continue;
        held[item.code] = shares;
        ranked.push({ code: item.code, name: item.name, shares, aum: shares * px });
      }
      const heads = selectHeads(ranked);
      if (!heads.length) continue;
      anomalyPath.push({
        date: day,
        close: bar.close,
        held,
        heads: heads.map((h) => h.code),
      });
      lastHeads = heads.map((h) => ({
        code: h.code,
        name: h.name ?? h.code,
        shares: h.shares ?? 0,
        aum: h.aum,
      }));
      const caps = capsByDay.get(day);
      const cap = caps ? Number(caps[spec.board] ?? 0) : 0;
      const aum = heads.reduce((s, h) => s + h.aum, 0);
      const totalShares = heads.reduce((s, h) => s + (h.shares ?? 0), 0);
      if (!(aum > 0) || !(totalShares > 0)) continue;
      const useCap = Boolean(caps) && cap > 0 && day >= HISTORY_START;
      weekly.push({
        group: spec.id,
        label: spec.label,
        date: day,
        heads: heads.map((h) => h.code).join(' '),
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        aum,
        market_cap: useCap ? cap : null,
        share_pct: useCap ? (aum / cap) * 100 : null,
        shares: totalShares,
      });
    }

    if (!weekly.length) throw new Error(`${spec.label} 离线周序列为空（检查 weeks/szse 缓存）`);

    const members: EtfMember[] = lastHeads.map((item) => ({
      group: spec.id,
      code: item.code,
      name: item.name,
      aum_yi: Math.round((item.aum / 1e8) * 100) / 100,
      shares_yi: Math.round((item.shares / 1e8) * 100) / 100,
    }));

    groups.push({
      id: spec.id,
      label: spec.label,
      token: spec.token,
      index: spec.index,
      index_name: spec.index_name,
      board: spec.board,
      market_name: spec.market_name,
      asof,
      members,
      weekly,
      flow: flowSummary(weekly),
      anomaly: csiAnomaly(anomalyPath, rule.total, rule.each, rule.sync),
      anomaly_rule: { ...rule },
    });
  }
  return groups;
}
