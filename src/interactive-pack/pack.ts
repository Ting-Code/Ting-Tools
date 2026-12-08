/** 打 zip（对齐 tools/interactive-pack/src/pack.py）。用 Node 内置 zlib 写 ZIP_DEFLATED，不引第三方库。 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { findRepoRoot } from '../shared/paths.js';
import { formatReport, validateDir } from './validate.js';

function walkFiles(root: string): string[] {
  const out: string[] = [];
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop()!;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) stack.push(full);
      else if (ent.isFile()) out.push(full);
    }
  }
  return out;
}

/** Python sorted(Path) 按各段比较；这里按 posix 相对路径的段逐段比较。 */
function pySorted(root: string, files: string[]): string[] {
  const rels = files.map((f) => path.relative(root, f).split(path.sep).join('/'));
  rels.sort((a, b) => {
    const pa = a.split('/');
    const pb = b.split('/');
    const n = Math.min(pa.length, pb.length);
    for (let i = 0; i < n; i++) {
      if (pa[i]! < pb[i]!) return -1;
      if (pa[i]! > pb[i]!) return 1;
    }
    return pa.length - pb.length;
  });
  return rels;
}

function dosDateTime(d: Date): { time: number; date: number } {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

export function writeZip(zipPath: string, entries: Array<{ name: string; data: Buffer; mtime: Date }>): void {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf-8');
    const crc = zlib.crc32(e.data) >>> 0;
    const comp = zlib.deflateRawSync(e.data, { level: 6 });
    const { time, date } = dosDateTime(e.mtime);
    const flags = 0x800; // UTF-8 文件名（Python 对非 ASCII 名也会置位）
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(flags, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(time, 10);
    lh.writeUInt16LE(date, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(e.data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    locals.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(flags, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(time, 12);
    ch.writeUInt16LE(date, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(e.data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  fs.writeFileSync(zipPath, Buffer.concat([...locals, cd, end]));
}

export class PackError extends Error {}

export function buildZip(
  srcDir: string,
  zipPath: string,
  platform = 'common',
  opts: { strict?: boolean; repoRoot?: string } = {},
): string {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const strict = opts.strict ?? true;
  const src = path.resolve(srcDir);
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });

  const report = validateDir(src, platform, repoRoot);
  if (strict && !report.ok) {
    throw new PackError('校验失败，拒绝打包：\n' + formatReport(report));
  }

  const entries: Array<{ name: string; data: Buffer; mtime: Date }> = [];
  for (const rel of pySorted(src, walkFiles(src))) {
    if (path.posix.basename(rel) === 'pack.meta.json') continue;
    const full = path.join(src, ...rel.split('/'));
    entries.push({ name: rel, data: fs.readFileSync(full), mtime: fs.statSync(full).mtime });
  }
  writeZip(zipPath, entries);
  return zipPath;
}
