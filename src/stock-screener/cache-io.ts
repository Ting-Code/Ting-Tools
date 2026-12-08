/** 对齐 tools/stock-screener/src/cache_io.py：写出 screener 运行结果。 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot, cacheDir } from '../shared/paths.js';

function todayIsoLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function writeRun(
  configName: string,
  hits: Array<Record<string, unknown>>,
  meta: Record<string, unknown>,
  opts: { asof?: string | null; repoRoot?: string; outDir?: string } = {},
): string {
  const repo = opts.repoRoot || findRepoRoot();
  const day = opts.asof || todayIsoLocal();
  const out =
    opts.outDir ||
    cacheDir(`screener_${configName}_${day}`, repo);
  fs.mkdirSync(out, { recursive: true });
  const cols = hits.length
    ? Array.from(
        hits.reduce((s, r) => {
          for (const k of Object.keys(r)) s.add(k);
          return s;
        }, new Set<string>()),
      )
    : ['code', 'name', 'board', 'close', 'pct_chg_5d', 'amount_yi', 'date'];
  const esc = (v: unknown) => {
    if (v == null) return '';
    const s = String(v);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [cols.join(',')].concat(
    hits.map((r) => cols.map((c) => esc(r[c])).join(',')),
  );
  // utf-8-sig like pandas
  fs.writeFileSync(path.join(out, 'hits.csv'), '\ufeff' + lines.join('\n') + '\n', 'utf-8');
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf-8');
  return out;
}
