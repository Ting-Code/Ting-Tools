/**
 * 深交所 ETF 份额分段缓存（对齐 etf_share._ensure_szse）。
 * 写出 cache/etf_holdings_src/szse/{start}_{end}.csv 与同名 .tried。
 * 单段不超过约 6 个月（交易所限制，与 Python 一致）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '../shared/paths.js';
import { fetchSzseEtfShares } from '../stock-data/holdings.js';

function holdingsSrc(repoRoot: string): string {
  return path.join(repoRoot, 'cache', 'etf_holdings_src');
}

function parseIso(d: string): Date {
  return new Date(`${d.slice(0, 10)}T00:00:00Z`);
}

function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function stamp(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, '');
}

function addMonths(iso: string, months: number): string {
  const d = parseIso(iso);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(y, m + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return toIso(target);
}

function addDays(iso: string, n: number): string {
  const d = parseIso(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}

function readCodes(csvPath: string): Set<string> {
  if (!fs.existsSync(csvPath)) return new Set();
  const text = fs.readFileSync(csvPath, 'utf8').replace(/^\ufeff/, '');
  const lines = text.split(/\r?\n/).filter(Boolean);
  const out = new Set<string>();
  if (!lines.length) return out;
  const cols = lines[0]!.split(',').map((c) => c.trim());
  const ci = cols.indexOf('code');
  if (ci < 0) return out;
  for (const ln of lines.slice(1)) {
    const code = (ln.split(',')[ci] ?? '').replace(/\D/g, '').padStart(6, '0');
    if (/^\d{6}$/.test(code)) out.add(code);
  }
  return out;
}

function readTried(triedPath: string): Set<string> {
  if (!fs.existsSync(triedPath)) return new Set();
  return new Set(
    fs
      .readFileSync(triedPath, 'utf8')
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

function writeCsv(csvPath: string, rows: Array<{ date: string; code: string; shares: number }>): void {
  const lines = ['date,code,shares'];
  for (const r of rows) lines.push(`${r.date},${r.code},${r.shares}`);
  fs.writeFileSync(csvPath, lines.join('\n') + '\n', 'utf8');
}

function readCsvRows(csvPath: string): Array<{ date: string; code: string; shares: number }> {
  if (!fs.existsSync(csvPath)) return [];
  const text = fs.readFileSync(csvPath, 'utf8').replace(/^\ufeff/, '');
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const cols = lines[0]!.split(',').map((c) => c.trim());
  const di = cols.indexOf('date');
  const ci = cols.indexOf('code');
  const si = cols.indexOf('shares');
  const out: Array<{ date: string; code: string; shares: number }> = [];
  for (const ln of lines.slice(1)) {
    const p = ln.split(',');
    const date = (p[di] ?? '').slice(0, 10);
    const code = (p[ci] ?? '').replace(/\D/g, '').padStart(6, '0');
    const shares = Number(p[si]);
    if (!date || !/^\d{6}$/.test(code) || !Number.isFinite(shares)) continue;
    out.push({ date, code, shares });
  }
  return out;
}

export interface SzseEnsureResult {
  chunks: number;
  fetched: number;
  rows: number;
}

/** 补齐深市 ETF 份额分段 CSV。返回合并后的行。 */
export async function ensureSzse(
  codes: string[],
  start: string,
  end: string,
  repoRoot = findRepoRoot(),
): Promise<{ rows: Array<{ date: string; code: string; shares: number }>; stats: SzseEnsureResult }> {
  const folder = path.join(holdingsSrc(repoRoot), 'szse');
  fs.mkdirSync(folder, { recursive: true });
  const wanted = codes.map((c) => c.replace(/\D/g, '').padStart(6, '0'));
  const frames: Array<{ date: string; code: string; shares: number }> = [];
  let cursor = start.slice(0, 10);
  const endIso = end.slice(0, 10);
  let chunks = 0;
  let fetched = 0;

  while (cursor <= endIso) {
    const six = addDays(addMonths(cursor, 6), -1);
    const chunkEnd = six < endIso ? six : endIso;
    const csvPath = path.join(folder, `${stamp(cursor)}_${stamp(chunkEnd)}.csv`);
    const triedPath = csvPath.replace(/\.csv$/i, '.tried');
    const tried = readTried(triedPath);
    const have = readCodes(csvPath);
    const need = wanted.some((code) => !have.has(code) && !tried.has(code));
    if (need) {
      console.log(`深交所份额 ${cursor} 至 ${chunkEnd}`);
      const raw = await fetchSzseEtfShares(stamp(cursor), stamp(chunkEnd));
      fetched++;
      const keep = new Set([...wanted, ...have]);
      const fetchedRows: Array<{ date: string; code: string; shares: number }> = [];
      for (const r of raw) {
        const code = r.code.replace(/\D/g, '').padStart(6, '0');
        if (!keep.has(code)) continue;
        fetchedRows.push({ date: r.date.slice(0, 10), code, shares: r.shares });
      }
      // 对齐 Python：用本次拉取、且 code 属于 keep 的行整表覆盖 CSV。
      writeCsv(csvPath, fetchedRows);
      for (const c of wanted) tried.add(c);
      fs.writeFileSync(triedPath, [...tried].sort().join('\n') + '\n', 'utf8');
    }
    frames.push(...readCsvRows(csvPath));
    chunks++;
    cursor = addDays(chunkEnd, 1);
  }

  return { rows: frames, stats: { chunks, fetched, rows: frames.length } };
}
