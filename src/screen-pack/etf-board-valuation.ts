/**
 * 板块估值页数据（对齐 etf_valuation.build_board_valuations）。
 * 默认只读 cache/etf_board_valuation_<asof>/*.csv；乐咕外网拉取仍走 Python。
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot, cacheRoot } from '../shared/paths.js';

export interface BoardValSpec {
  id: string;
  title: string;
  index: string;
  index_name: string;
  pe_label: string;
  pb_label: string;
  script: string;
}

export const BOARD_VAL_GROUPS: BoardValSpec[] = [
  {
    id: 'csi300',
    title: '沪深300估值',
    index: 'sh000300',
    index_name: '沪深300',
    pe_label: '乐咕沪深300滚动市盈率',
    pb_label: '乐咕沪深300滚动市净率',
    script:
      '这一页看沪深300的历史估值和点位。\n' +
      '红线是乐咕滚动市盈率，蓝线是滚动市净率，绿线是沪深300点位。三条轴各自拉满，不是同一刻度。\n' +
      '只比较位置，不给操作建议。数据仅供参考。',
  },
  {
    id: 'star50',
    title: '科创50估值',
    index: 'sh000688',
    index_name: '科创50',
    pe_label: '乐咕科创板市盈率',
    pb_label: '乐咕科创板市净率',
    script:
      '这一页看科创50点位，和乐咕科创板的市盈率、市净率。\n' +
      'PE/PB 是科创板整体，不是按科创50成分再加权。三条轴各自拉满。\n' +
      '只比较位置，不给操作建议。数据仅供参考。',
  },
  {
    id: 'chinext',
    title: '创业板估值',
    index: 'sz399006',
    index_name: '创业板指',
    pe_label: '乐咕创业板50滚动市盈率',
    pb_label: '乐咕创业板50滚动市净率',
    script:
      '这一页看创业板指点位，和乐咕创业板50的滚动市盈率、市净率。\n' +
      '点位是创业板指，PE/PB 是创业板50，口径不一样。三条轴各自拉满。\n' +
      '只比较位置，不给操作建议。数据仅供参考。',
  },
];

export interface BoardValPoint {
  date: string;
  quarter_end: string;
  price: number | null;
  pe: number | null;
  pb: number | null;
  incomplete: boolean;
}

export interface BoardValPage {
  title: string;
  tag: string;
  script: string;
  chart: {
    kind: 'val';
    index: string;
    rightName: string;
    rightKey: string;
    rightKind: string;
    peNow: number | null;
    peLabel: string;
    pbLabel: string;
    points: BoardValPoint[];
  };
}

function parseCsv(text: string): BoardValPoint[] {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const cols = lines[0]!.split(',').map((c) => c.trim());
  const idx = Object.fromEntries(cols.map((c, i) => [c, i]));
  const num = (v: string) => {
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const out: BoardValPoint[] = [];
  for (const ln of lines.slice(1)) {
    const p = ln.split(',');
    out.push({
      date: (p[idx.date!] ?? '').slice(0, 10),
      quarter_end: (p[idx.quarter_end!] ?? '').slice(0, 10),
      price: num(p[idx.price!] ?? ''),
      pe: num(p[idx.pe!] ?? ''),
      pb: num(p[idx.pb!] ?? ''),
      incomplete: String(p[idx.incomplete!] ?? '').toLowerCase() === 'true',
    });
  }
  return out.filter((r) => r.pe != null || r.pb != null || r.price != null);
}

/** 精确 asof 目录，否则取 <= asof 的最近 cache/etf_board_valuation_*。 */
export function resolveBoardValCacheDir(asof: string, repoRoot = findRepoRoot()): string | null {
  const root = cacheRoot(repoRoot);
  const exact = path.join(root, `etf_board_valuation_${asof}`);
  if (fs.existsSync(exact)) return exact;
  const dirs = fs
    .readdirSync(root)
    .filter((n) => n.startsWith('etf_board_valuation_'))
    .map((n) => ({ n, day: n.slice('etf_board_valuation_'.length) }))
    .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.day) && x.day <= asof)
    .sort((a, b) => (a.day < b.day ? -1 : 1));
  if (!dirs.length) return null;
  return path.join(root, dirs[dirs.length - 1]!.n);
}

export function buildBoardValuationsFromCache(asof: string, repoRoot = findRepoRoot()): BoardValPage[] {
  const dir = resolveBoardValCacheDir(asof, repoRoot);
  if (!dir) {
    throw new Error(
      `无板块估值缓存 cache/etf_board_valuation_*（asof<=${asof}）。` +
        `请先用 Python：python tools/screen-pack/scripts/generate_etf_episode.py 或 etf_valuation 写缓存。` +
        `乐咕外网拉取未迁到 TS。`,
    );
  }
  const pages: BoardValPage[] = [];
  for (const spec of BOARD_VAL_GROUPS) {
    const csvPath = path.join(dir, `${spec.id}_valuation.csv`);
    if (!fs.existsSync(csvPath)) {
      throw new Error(`缺少估值 CSV: ${csvPath}`);
    }
    const rows = parseCsv(fs.readFileSync(csvPath, 'utf8'));
    if (!rows.length) throw new Error(`没有 ${spec.title} 估值点`);
    let peNow: number | null = null;
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i]!.pe != null) {
        peNow = rows[i]!.pe;
        break;
      }
    }
    pages.push({
      title: spec.title,
      tag: spec.index_name,
      script: spec.script,
      chart: {
        kind: 'val',
        index: spec.index_name,
        rightName: '',
        rightKey: 'pe',
        rightKind: 'pe',
        peNow,
        peLabel: spec.pe_label,
        pbLabel: spec.pb_label,
        points: rows,
      },
    });
  }
  return pages;
}
