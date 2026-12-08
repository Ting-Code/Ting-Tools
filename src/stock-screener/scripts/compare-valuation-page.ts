/**
 * 对照 TS 与 Python 估值页数据层（series.csv + snapshot 关键字段）。
 *   npx tsx src/stock-screener/scripts/compare-valuation-page.ts --py cache/pe_300750_2026-11-18 --ts D:\tmp\...\pe_300750_...
 * 或：先生成 TS 到 --out，再与指定 Python 目录比。
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '../../shared/paths.js';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  if (!lines.length) return { headers: [], rows: [] };
  const headers = lines[0]!.split(',');
  const rows = lines.slice(1).filter(Boolean).map((ln) => {
    const cols = ln.split(',');
    const o: Record<string, string> = {};
    headers.forEach((h, i) => (o[h] = cols[i] ?? ''));
    return o;
  });
  return { headers, rows };
}

function near(a: number | null, b: number | null, eps = 1e-4): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  return Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
}

function main(): number {
  const args = process.argv.slice(2);
  const pyDir = argValue(args, '--py');
  const tsDir = argValue(args, '--ts');
  if (!pyDir || !tsDir) {
    console.error('需要 --py <Python pe 目录> --ts <TS pe 目录>');
    return 2;
  }
  const pySnap = JSON.parse(fs.readFileSync(path.join(pyDir, 'snapshot.json'), 'utf-8'));
  const tsSnap = JSON.parse(fs.readFileSync(path.join(tsDir, 'snapshot.json'), 'utf-8'));
  const keys = ['pe', 'pb', 'price', 'div_yield_pct'] as const;
  let ok = true;
  for (const k of keys) {
    const a = pySnap[k] == null ? null : Number(pySnap[k]);
    const b = tsSnap[k] == null ? null : Number(tsSnap[k]);
    // 不同 asof 时只提示；同 asof 严格比
    if (String(pySnap.asof).slice(0, 10) === String(tsSnap.asof).slice(0, 10)) {
      if (!near(a, b, 1e-3)) {
        console.error(`DIFF snapshot.${k}: py=${a} ts=${b}`);
        ok = false;
      }
    }
  }
  const pySeriesPath = path.join(pyDir, 'series.csv');
  const tsSeriesPath = path.join(tsDir, 'series.csv');
  if (fs.existsSync(pySeriesPath) && fs.existsSync(tsSeriesPath)) {
    const py = parseCsv(fs.readFileSync(pySeriesPath, 'utf-8'));
    const ts = parseCsv(fs.readFileSync(tsSeriesPath, 'utf-8'));
    console.log(`series rows py=${py.rows.length} ts=${ts.rows.length}`);
    // 按 anchor_date 对齐比 pe/pb
    const tsMap = new Map(ts.rows.map((r) => [r.anchor_date?.slice(0, 10) || r.date?.slice(0, 10), r]));
    let matched = 0;
    let mism = 0;
    for (const r of py.rows) {
      const key = (r.anchor_date || r.date || '').slice(0, 10);
      const t = tsMap.get(key);
      if (!t) continue;
      matched++;
      const peOk = near(
        r.pe === '' || r.pe === 'nan' ? null : Number(r.pe),
        t.pe === '' || t.pe === 'nan' ? null : Number(t.pe),
        1e-3,
      );
      const pbOk = near(
        r.pb === '' || r.pb === 'nan' ? null : Number(r.pb),
        t.pb === '' || t.pb === 'nan' ? null : Number(t.pb),
        1e-3,
      );
      if (!peOk || !pbOk) mism++;
    }
    console.log(`aligned=${matched} mismatches=${mism}`);
    if (mism > 0) ok = false;
  } else {
    console.log('series.csv 缺一侧，仅对照 snapshot（若 asof 相同）');
  }
  console.log(
    ok
      ? 'OK valuation-page 数据层对照通过'
      : 'FAIL valuation-page 对照（若 asof 不同属预期，请用同日生成）',
  );
  return ok ? 0 : 1;
}

process.exitCode = main();
