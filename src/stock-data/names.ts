/** 通达信本地证券简称（对齐 tools/stock-data/src/tdx_day.py load_security_names）。读 hq_cache 的 shs/szs/bjs.tnf，不走网络。 */
import fs from 'node:fs';
import path from 'node:path';
import { tdxRoot } from './paths.js';

export function loadSecurityNames(): Map<string, string> {
  const root = tdxRoot();
  const out = new Map<string, string>();
  if (!root) return out;
  const rec = 360;
  const gbk = new TextDecoder('gbk');
  for (const filename of ['shs.tnf', 'szs.tnf', 'bjs.tnf']) {
    const p = path.join(root, 'T0002', 'hq_cache', filename);
    if (!fs.existsSync(p) || !fs.statSync(p).isFile()) continue;
    const raw = fs.readFileSync(p);
    const body = raw.length > 50 ? raw.subarray(50) : raw;
    const n = Math.floor(body.length / rec);
    for (let i = 0; i < n; i++) {
      const chunk = body.subarray(i * rec, (i + 1) * rec);
      const code = chunk.subarray(0, 6).toString('ascii');
      if (!/^\d{6}$/.test(code)) continue;
      let tail = chunk.subarray(31);
      const nul = tail.indexOf(0);
      if (nul >= 0) tail = tail.subarray(0, nul);
      const name = gbk.decode(tail).split(/\s+/u).filter(Boolean).join('');
      if (name) out.set(code, name);
    }
  }
  return out;
}
