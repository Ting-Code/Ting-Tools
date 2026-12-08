/**
 * ETF 份额与板块总市值外网拉取（对齐 tools/stock-data/src/holdings.py）。
 * 不经 akshare：直连上交所 query / 深交所 ShowReport。
 */
const SSE_HEADERS: Record<string, string> = {
  Referer: 'https://www.sse.com.cn/',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/88.0.4324.150 Safari/537.36',
};

export function yyyymmdd(date: string): string {
  const digits = date.replace(/\D/g, '');
  if (digits.length !== 8) throw new Error(`日期需要 YYYYMMDD: ${date}`);
  return digits;
}

function dashed(day: string): string {
  const d = yyyymmdd(day);
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
}

export interface EtfShareRow {
  code: string;
  shares: number;
}

export interface SzseShareRow {
  date: string;
  code: string;
  shares: number;
}

async function getJson(url: string, headers: Record<string, string>): Promise<any> {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

async function getBuffer(url: string, headers: Record<string, string>): Promise<ArrayBuffer> {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.arrayBuffer();
}

/** 上交所某一天全部 ETF 份额。单位：份（akshare 已 *10000）。 */
export async function fetchSseEtfShares(date: string): Promise<EtfShareRow[]> {
  const day = dashed(date);
  const params = new URLSearchParams({
    isPagination: 'true',
    'pageHelp.pageSize': '10000',
    'pageHelp.pageNo': '1',
    'pageHelp.beginPage': '1',
    'pageHelp.cacheSize': '1',
    'pageHelp.endPage': '1',
    sqlId: 'COMMON_SSE_ZQPZ_ETFZL_XXPL_ETFGM_SEARCH_L',
    STAT_DATE: day,
  });
  const url = `https://query.sse.com.cn/commonQuery.do?${params}`;
  const data = await getJson(url, SSE_HEADERS);
  const rows = (data?.result ?? []) as Array<Record<string, unknown>>;
  const out: EtfShareRow[] = [];
  for (const r of rows) {
    const code = String(r.SEC_CODE ?? '').padStart(6, '0');
    const vol = Number(r.TOT_VOL);
    if (!/^\d{6}$/.test(code) || !Number.isFinite(vol)) continue;
    out.push({ code, shares: vol * 10000 });
  }
  return out;
}

/**
 * 深交所一段日期 ETF 份额。返回 xlsx 需解析；用简易 ZIP+sharedStrings 解析首表。
 * 日期范围勿超 6 个月（交易所限制）。
 */
export async function fetchSzseEtfShares(start: string, end: string): Promise<SzseShareRow[]> {
  const s = dashed(start);
  const e = dashed(end);
  const params = new URLSearchParams({
    SHOWTYPE: 'xlsx',
    CATALOGID: 'scsj_fund_jjgm',
    TABKEY: 'tab1',
    txtStart: s,
    txtEnd: e,
    jjlb: 'ETF',
    random: String(Math.random()),
  });
  const url = `https://www.szse.cn/api/report/ShowReport?${params}`;
  const buf = await getBuffer(url, {
    Host: 'www.szse.cn',
    Referer: 'https://www.szse.cn/market/fund/volume/etf/index.html',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
  });
  return parseSzseFundXlsx(Buffer.from(buf));
}

/** 深交所证券类别总市值（元）。 */
export async function fetchSzseSummaryCaps(date: string): Promise<Record<string, number>> {
  const day = dashed(date);
  const params = new URLSearchParams({
    SHOWTYPE: 'xlsx',
    CATALOGID: '1803_sczm',
    TABKEY: 'tab1',
    txtQueryDate: day,
    random: String(Math.random()),
  });
  const url = `http://www.szse.cn/api/report/ShowReport?${params}`;
  const buf = await getBuffer(url, {
    'User-Agent': 'Mozilla/5.0',
  });
  return parseSzseSummaryXlsx(Buffer.from(buf));
}

/**
 * 板块总市值，单位元。star / chinext / all。
 * 对齐 holdings.fetch_board_caps。
 */
export async function fetchBoardCaps(date: string): Promise<Record<string, number> | null> {
  const day = yyyymmdd(date);
  const dash = dashed(day);
  const params = new URLSearchParams({
    sqlId: 'COMMON_SSE_SJ_GPSJ_CJGK_MRGK_C',
    PRODUCT_CODE: '01,02,03,11,17',
    type: 'inParams',
    SEARCH_DATE: dash,
  });
  const url = `https://query.sse.com.cn/commonQuery.do?${params}`;
  const data = await getJson(url, SSE_HEADERS);
  const rows = (data?.result ?? []) as Array<Record<string, unknown>>;
  const byCode: Record<string, number> = {};
  for (const row of rows) {
    const value = Number(row.TOTAL_VALUE);
    if (Number.isFinite(value)) byCode[String(row.PRODUCT_CODE)] = value * 1e8;
  }
  if (!('01' in byCode) || !('03' in byCode)) return null;
  const summary = await fetchSzseSummaryCaps(day);
  const szMain = summary['主板A股'];
  const chinext = summary['创业板A股'];
  if (szMain == null || chinext == null || !Number.isFinite(szMain) || !Number.isFinite(chinext)) {
    return null;
  }
  const star = byCode['03']!;
  const total = byCode['01']! + star + szMain + chinext;
  return { star, chinext, all: total };
}

// ---- minimal xlsx (sheet1) via unzip + shared strings ----
import { inflateRawSync } from 'node:zlib';

function findZipEntries(buf: Buffer): Map<string, Buffer> {
  // Prefer central directory (local headers may use data descriptors / zero sizes).
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('xlsx zip: EOCD not found');
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  let i = cdOffset;
  while (i + 46 <= buf.length && buf.readUInt32LE(i) === 0x02014b50) {
    const method = buf.readUInt16LE(i + 10);
    const compSize = buf.readUInt32LE(i + 20);
    const nameLen = buf.readUInt16LE(i + 28);
    const extraLen = buf.readUInt16LE(i + 30);
    const commentLen = buf.readUInt16LE(i + 32);
    const localHeader = buf.readUInt32LE(i + 42);
    const name = buf.subarray(i + 46, i + 46 + nameLen).toString('utf8');
    const localNameLen = buf.readUInt16LE(localHeader + 26);
    const localExtraLen = buf.readUInt16LE(localHeader + 28);
    const dataStart = localHeader + 30 + localNameLen + localExtraLen;
    const comp = buf.subarray(dataStart, dataStart + compSize);
    let raw: Buffer;
    if (method === 0) raw = Buffer.from(comp);
    else if (method === 8) raw = inflateRawSync(comp);
    else throw new Error(`unsupported zip method ${method} for ${name}`);
    out.set(name, raw);
    i += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const re = /<si>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const chunk = m[1]!;
    const texts = [...chunk.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => decodeXml(x[1]!));
    strings.push(texts.join(''));
  }
  return strings;
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function sheetRows(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  const rowRe = /<row[^>]*>([\s\S]*?)<\/row>/g;
  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(xml))) {
    const rowXml = rm[1]!;
    const cells: string[] = [];
    const cellRe = /<c([^>]*)>([\s\S]*?)<\/c>|<c([^>]*)\/>/g;
    let cm: RegExpExecArray | null;
    while ((cm = cellRe.exec(rowXml))) {
      const attrs = cm[1] || cm[3] || '';
      const body = cm[2] || '';
      const ref = /r="([A-Z]+)(\d+)"/.exec(attrs);
      const colLetters = ref?.[1] ?? 'A';
      let col = 0;
      for (const ch of colLetters) col = col * 26 + (ch.charCodeAt(0) - 64);
      col -= 1;
      while (cells.length < col) cells.push('');
      const t = /t="([^"]*)"/.exec(attrs)?.[1];
      if (t === 's') {
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '';
        cells[col] = shared[Number(v)] ?? '';
      } else if (t === 'inlineStr') {
        const v = /<t[^>]*>([\s\S]*?)<\/t>/.exec(body)?.[1] ?? '';
        cells[col] = decodeXml(v);
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '';
        cells[col] = v;
      }
    }
    rows.push(cells);
  }
  return rows;
}

function parseWorkbookSheet1(buf: Buffer): string[][] {
  const entries = findZipEntries(buf);
  const sharedXml = entries.get('xl/sharedStrings.xml')?.toString('utf8') ?? '';
  const shared = sharedXml ? parseSharedStrings(sharedXml) : [];
  // prefer first worksheet
  let sheetXml =
    entries.get('xl/worksheets/sheet1.xml')?.toString('utf8') ??
    [...entries.entries()].find(([k]) => k.startsWith('xl/worksheets/sheet'))?.[1]?.toString('utf8');
  if (!sheetXml) throw new Error('xlsx missing sheet1');
  return sheetRows(sheetXml, shared);
}

function parseSzseFundXlsx(buf: Buffer): SzseShareRow[] {
  const rows = parseWorkbookSheet1(buf);
  if (rows.length < 2) return [];
  const out: SzseShareRow[] = [];
  for (const r of rows.slice(1)) {
    const dateRaw = (r[0] ?? '').trim();
    const code = String(r[1] ?? '').replace(/\D/g, '').padStart(6, '0');
    const shares = Number(String(r[3] ?? '').replace(/,/g, ''));
    if (!code || !/^\d{6}$/.test(code) || !Number.isFinite(shares)) continue;
    let date = dateRaw;
    if (dateRaw.includes('-')) date = dateRaw.slice(0, 10);
    else if (/^\d{8}$/.test(dateRaw)) date = `${dateRaw.slice(0, 4)}-${dateRaw.slice(4, 6)}-${dateRaw.slice(6, 8)}`;
    else if (/^\d+(\.\d+)?$/.test(dateRaw)) {
      // Excel serial day (1899-12-30 epoch, matching openpyxl/akshare)
      const serial = Number(dateRaw);
      const ms = Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000;
      date = new Date(ms).toISOString().slice(0, 10);
    }
    out.push({ date, code, shares });
  }
  return out;
}

function parseSzseSummaryXlsx(buf: Buffer): Record<string, number> {
  const rows = parseWorkbookSheet1(buf);
  const out: Record<string, number> = {};
  for (const r of rows.slice(1)) {
    const name = String(r[0] ?? '').trim();
    const cap = Number(String(r[3] ?? '').replace(/,/g, ''));
    if (name && Number.isFinite(cap)) out[name] = cap;
  }
  return out;
}

