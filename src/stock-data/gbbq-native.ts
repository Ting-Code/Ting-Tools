/**
 * 通达信 gbbq 原生解密（对齐 pytdx.reader.GbbqReader）。
 * 密钥来自 pytdx 同款 hexdump_keys；输出列与 Python tdx_xdxr._parse_gbbq 一致。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { XdxrEvent } from './types.js';
import { tdxGbbq } from './paths.js';

function u32(n: number): number {
  return n >>> 0;
}

function readU32LE(buf: Uint8Array, off: number): number {
  return (
    (buf[off]! |
      (buf[off + 1]! << 8) |
      (buf[off + 2]! << 16) |
      (buf[off + 3]! << 24)) >>>
    0
  );
}

function writeU32LE(buf: Uint8Array, off: number, value: number): void {
  const v = u32(value);
  buf[off] = v & 0xff;
  buf[off + 1] = (v >>> 8) & 0xff;
  buf[off + 2] = (v >>> 16) & 0xff;
  buf[off + 3] = (v >>> 24) & 0xff;
}

function loadKeys(): Uint8Array {
  const base = path.dirname(fileURLToPath(import.meta.url));
  const hexPath = path.join(base, 'gbbq_keys.hex');
  const hex = fs.readFileSync(hexPath, 'utf8').replace(/[^0-9a-fA-F]/g, '');
  if (hex.length % 2 !== 0) throw new Error('gbbq_keys.hex invalid length');
  return Buffer.from(hex, 'hex');
}

function decryptBlock(binKeys: Uint8Array, encryptData: Uint8Array, dataOffset: number): Uint8Array {
  // 3 rounds × 8 bytes decrypted
  const clear = new Uint8Array(24);
  let offset = dataOffset;
  let clearPos = 0;
  for (let i = 0; i < 3; i++) {
    let eax = readU32LE(binKeys, 0x44);
    let ebx = readU32LE(encryptData, offset);
    let num = u32(eax ^ ebx);
    let numold = readU32LE(encryptData, offset + 4);
    for (let j = 0x40; j >= 4; j -= 4) {
      ebx = (num & 0xff0000) >>> 16;
      eax = readU32LE(binKeys, ebx * 4 + 0x448);
      ebx = num >>> 24;
      const eaxAdd1 = readU32LE(binKeys, ebx * 4 + 0x48);
      eax = u32(eax + eaxAdd1);
      ebx = (num & 0xff00) >>> 8;
      const eaxXor = readU32LE(binKeys, ebx * 4 + 0x848);
      eax = u32(eax ^ eaxXor);
      ebx = num & 0xff;
      const eaxAdd2 = readU32LE(binKeys, ebx * 4 + 0xc48);
      eax = u32(eax + eaxAdd2);
      const eaxXor2 = readU32LE(binKeys, j);
      eax = u32(eax ^ eaxXor2);
      ebx = num;
      num = u32(numold ^ eax);
      numold = ebx;
    }
    const numoldOp = readU32LE(binKeys, 0);
    numold = u32(numold ^ numoldOp);
    writeU32LE(clear, clearPos, numold);
    writeU32LE(clear, clearPos + 4, num);
    clearPos += 8;
    offset += 8;
  }
  return clear;
}

function dateFromYmdInt(n: number): string | null {
  const s = String(n);
  if (!/^\d{8}$/.test(s)) return null;
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

/** 解密 gbbq 文件为 XdxrEvent 列表（全 category）。 */
export function parseGbbqNative(filePath: string): XdxrEvent[] {
  const binKeys = loadKeys();
  const content = fs.readFileSync(filePath);
  let pos = 0;
  const count = content.readUInt32LE(pos);
  pos += 4;
  let dataOffset = pos;
  const out: XdxrEvent[] = [];
  for (let n = 0; n < count; n++) {
    const clear24 = decryptBlock(binKeys, content, dataOffset);
    dataOffset += 24;
    const tail = content.subarray(dataOffset, dataOffset + 5);
    dataOffset += 5;
    const clear = Buffer.concat([Buffer.from(clear24), Buffer.from(tail)]);
    // <B7sIBffff
    const market = clear.readUInt8(0);
    const code = clear.subarray(1, 8).toString('utf8').replace(/\0/g, '').padStart(6, '0');
    const datetime = clear.readUInt32LE(8);
    const category = clear.readUInt8(12);
    const fenhong = clear.readFloatLE(13);
    const peigujia = clear.readFloatLE(17);
    const songzhuangu = clear.readFloatLE(21);
    const peigu = clear.readFloatLE(25);
    const date = dateFromYmdInt(datetime);
    if (!date || !/^\d{6}$/.test(code)) continue;
    out.push({
      market,
      code,
      date,
      category,
      fenhong,
      peigujia,
      songzhuangu,
      peigu,
    });
  }
  return out;
}

export function loadGbbqNative(filePath?: string): XdxrEvent[] {
  const src = filePath ?? tdxGbbq();
  if (!src || !fs.existsSync(src)) {
    throw new Error('未找到通达信 gbbq，请设置 TDX_DIR / TDX_GBBQ');
  }
  return parseGbbqNative(src);
}
