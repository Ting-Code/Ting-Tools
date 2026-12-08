/**
 * 头部 ETF 持有规模静态页（对齐 tools/stock-screener/src/etf_page.py write_page）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface EtfMember {
  group: string;
  code: string;
  name: string;
  aum_yi: number;
  shares_yi: number;
}

export interface EtfWeeklyRow {
  group: string;
  label: string;
  date: string;
  heads: string;
  open: number;
  high: number;
  low: number;
  close: number;
  aum: number;
  market_cap: number | null;
  share_pct: number | null;
  shares: number;
}

export interface EtfAnomalyPoint {
  date: string;
  close: number;
  total: number;
  sync: number;
  ret: number;
  kind: string;
}

export interface EtfGroup {
  id: string;
  label: string;
  token?: string;
  index: string;
  index_name: string;
  board: string;
  market_name: string;
  asof: string | Date;
  members: EtfMember[];
  weekly: EtfWeeklyRow[];
  flow: { text: string; [k: string]: unknown };
  anomaly: EtfAnomalyPoint[];
  anomaly_rule: { id: string; index: string; total: number; each: number; sync: number; [k: string]: unknown };
}

function templatePath(): string {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), '_etf_page_template.html');
}

function round(n: number, d: number): number {
  const p = 10 ** d;
  return Math.round(n * p) / p;
}

function flowChart(group: EtfGroup): Record<string, unknown> {
  const series = group.anomaly;
  const rule = group.anomaly_rule;
  const total = Number(rule.total);
  const each = Number(rule.each);
  const syncN = Number(rule.sync);
  const indexName = group.index_name;
  const counter = series.filter((p) => p.kind === 'counter');
  const syncup = series.filter((p) => p.kind === 'syncup');
  const sell = series.filter((p) => p.kind === 'sell');
  const venue = ({ star50: '上交所', chinext: '深交所' } as Record<string, string>)[group.id] ?? '上交所、深交所';
  return {
    points: series,
    index: indexName,
    each,
    title: `周净申购：当周头部 ETF 在${venue}公布的份额，本周末减去上周末。头部按当周持有规模重选`,
    axis:
      `纵坐标：左轴是${indexName}收盘点位，通达信不复权。` +
      `右轴是合计周净申购，单位亿份。深红和橙色是合计至少 ${total} 亿份且至少 ${syncN} 只各超过 ${each} 亿份。` +
      `绿柱是合计净赎回至少 ${total} 亿份。`,
    note:
      `深红柱是${indexName}当周下跌、合计净申购至少 ${total} 亿份，且至少 ${syncN} 只各超过 ${each} 亿份，共 ${counter.length} 周。` +
      `橙柱是同样的规模，但指数当周收涨，共 ${syncup.length} 周。` +
      `绿柱是合计净赎回至少 ${total} 亿份，共 ${sell.length} 周。` +
      '浅蓝柱是指数上涨、又没有这么多只一起放量的申购。',
  };
}

export function buildEtfPanels(groups: EtfGroup[]): Record<string, unknown>[] {
  const panels: Record<string, unknown>[] = [];
  for (const group of groups) {
    const weekly = group.weekly;
    if (!weekly.length) continue;
    const last = weekly[weekly.length - 1]!;
    const sharesPct = weekly.map((r) => r.share_pct).filter((x): x is number => x != null && Number.isFinite(x));
    const span =
      sharesPct.length > 0
        ? `${Math.min(...sharesPct).toFixed(2)}%–${Math.max(...sharesPct).toFixed(2)}%`
        : '—';
    panels.push({
      label: group.label,
      market: group.market_name,
      index: group.index_name,
      last_share: last.share_pct == null ? null : round(last.share_pct, 2),
      last_aum_yi: round(last.aum / 1e8, 0),
      last_cap_yi: last.market_cap == null ? null : round(last.market_cap / 1e8, 0),
      span,
      flow: group.flow.text,
      members: group.members,
      flowChart: flowChart(group),
      points: weekly.map((row) => ({
        date: row.date.slice(0, 10),
        open: round(row.open, 2),
        high: round(row.high, 2),
        low: round(row.low, 2),
        close: round(row.close, 2),
        share: row.share_pct == null || !Number.isFinite(row.share_pct) ? null : round(row.share_pct, 3),
        lots: round(row.shares / 1e8, 2),
        aum: row.aum == null || !Number.isFinite(row.aum) ? null : round(row.aum / 1e8, 1),
        cap: row.market_cap == null || !Number.isFinite(row.market_cap) ? null : round(row.market_cap / 1e8, 0),
      })),
    });
  }
  return panels;
}

export function writeEtfPage(groups: EtfGroup[], outPath: string): string {
  if (!groups.length) throw new Error('writeEtfPage: groups empty');
  const asofRaw = groups[0]!.asof;
  const asof =
    typeof asofRaw === 'string'
      ? asofRaw.slice(0, 10)
      : new Date(asofRaw).toISOString().slice(0, 10);
  const payload = { panels: buildEtfPanels(groups) };
  // Python: json.dumps(...).replace("<", "\\u003c")
  const data = JSON.stringify(payload).replace(/</g, '\\u003c');
  const tpl = fs.readFileSync(templatePath(), 'utf8');
  const html = tpl.replace(/__ASOF__/g, asof).replace('__DATA__', data);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  return outPath;
}
