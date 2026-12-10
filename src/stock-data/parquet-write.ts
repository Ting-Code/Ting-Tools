/**
 * 用 hyparquet-writer 写本地 parquet（对齐 Python df.to_parquet(index=False) 可读布局）。
 * 日期列写成 UTC 午夜 TIMESTAMP（毫秒），与现有 em_dividend / em_fx 一致；利润表旧缓存是 MICROS，读取端已兼容。
 */
import fs from 'node:fs';
import path from 'node:path';
import { parquetWriteFile } from 'hyparquet-writer';

export type ColType = 'STRING' | 'DOUBLE' | 'INT64' | 'BOOLEAN' | 'TIMESTAMP';

export interface ColumnSpec {
  name: string;
  type: ColType;
}

/** ISO YYYY-MM-DD → UTC 午夜 Date（写入 TIMESTAMP 不串日）。 */
export function utcMidnight(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const s = String(iso).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  return new Date(`${s}T00:00:00.000Z`);
}

function guessType(values: unknown[]): ColType {
  for (const v of values) {
    if (v == null) continue;
    if (v instanceof Date) return 'TIMESTAMP';
    if (typeof v === 'boolean') return 'BOOLEAN';
    if (typeof v === 'number') return 'DOUBLE';
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return 'TIMESTAMP';
    return 'STRING';
  }
  return 'STRING';
}

function coerce(values: unknown[], type: ColType): unknown[] {
  return values.map((v) => {
    if (v == null) return null;
    if (type === 'TIMESTAMP') {
      if (v instanceof Date) return v;
      if (typeof v === 'string') return utcMidnight(v);
      if (typeof v === 'number') return new Date(v);
      return null;
    }
    if (type === 'DOUBLE') {
      const n = typeof v === 'number' ? v : Number(v);
      return Number.isFinite(n) ? n : null;
    }
    if (type === 'INT64') {
      const n = typeof v === 'number' ? v : Number(v);
      return Number.isFinite(n) ? Math.trunc(n) : null;
    }
    if (type === 'BOOLEAN') return Boolean(v);
    return String(v);
  });
}

/** 按行对象写出 parquet；可选 schema 指定列类型，否则按首个非空值猜测。 */
export function writeParquetRows(
  filePath: string,
  rows: Array<Record<string, unknown>>,
  schema?: ColumnSpec[],
): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  if (!rows.length) {
    const cols = schema?.length ? schema : [{ name: '_empty', type: 'STRING' as ColType }];
    parquetWriteFile({
      filename: filePath,
      columnData: cols.map((c) => ({ name: c.name, data: [], type: c.type })),
    });
    return;
  }
  const names = schema?.map((c) => c.name) ?? Object.keys(rows[0]!);
  const typeMap = new Map((schema || []).map((c) => [c.name, c.type]));
  const columnData = names.map((name) => {
    const raw = rows.map((r) => r[name] ?? null);
    const type = typeMap.get(name) ?? guessType(raw);
    return { name, data: coerce(raw, type), type };
  });
  parquetWriteFile({ filename: filePath, columnData });
}

export function writeMetaJson(filePath: string, payload: Record<string, unknown>): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(
    filePath,
    JSON.stringify({ ...payload, written_at: new Date().toISOString() }, null, 2) + '\n',
    'utf-8',
  );
}
