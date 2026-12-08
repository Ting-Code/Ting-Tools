/**
 * 乐咕乐股 PE/PB 拉取（对齐 akshare stock_*_pe/pb_lg）。
 * token = hash_code.hex(today)；请求带页面 CSRF。
 * 失败时请继续用 Python etf_valuation / generate_etf_episode。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

export interface LeguPoint {
  date: string;
  pe?: number | null;
  pb?: number | null;
}

function todayIso(): string {
  // Asia/Shanghai calendar date for token (box/user is UTC+8)
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(new Date()); // YYYY-MM-DD
}

function leguToken(): string {
  const hashPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '_legu_hash.js');
  const code = fs.readFileSync(hashPath, 'utf8');
  const sandbox: { hex?: (s: string) => string } = {};
  vm.createContext(sandbox);
  vm.runInContext(code + '\nthis.hex = hex;', sandbox);
  if (typeof sandbox.hex !== 'function') throw new Error('legu hash_code missing hex()');
  return String(sandbox.hex(todayIso())).toLowerCase();
}

async function cookieCsrf(pageUrl: string): Promise<{ cookie: string; csrf: string }> {
  const res = await fetch(pageUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
  });
  if (!res.ok) throw new Error(`legulegu page HTTP ${res.status}`);
  const html = await res.text();
  const m = html.match(/<meta\s+name=["']_csrf["']\s+content=["']([^"']+)["']/i);
  if (!m) throw new Error('legulegu 页面中未找到 _csrf');
  const cookie = res.headers.getSetCookie?.().join('; ') || res.headers.get('set-cookie') || '';
  return { cookie, csrf: m[1]! };
}

async function getJson(url: string, pageUrl: string, params: Record<string, string>): Promise<any> {
  const token = leguToken();
  const { cookie, csrf } = await cookieCsrf(pageUrl);
  const qs = new URLSearchParams({ ...params, token });
  const res = await fetch(`${url}?${qs}`, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'X-CSRF-Token': csrf,
      Cookie: cookie,
      Referer: pageUrl,
    },
  });
  if (!res.ok) throw new Error(`legulegu API HTTP ${res.status} ${url}`);
  return res.json();
}

function toDateIso(v: unknown): string | null {
  if (typeof v === 'number') {
    // ms epoch
    const d = new Date(v);
    // Asia/Shanghai Y-M-D
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  }
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  return null;
}

const INDEX_PE_MAP: Record<string, string> = {
  沪深300: '000300.SH',
  创业板50: '399673.SZ',
};

/** 指数滚动市盈率（akshare 列「滚动市盈率」= addTtmPe）。 */
export async function fetchIndexPeLg(symbol: string): Promise<Array<{ date: string; pe: number }>> {
  const indexCode = INDEX_PE_MAP[symbol];
  if (!indexCode) throw new Error(`不支持的指数 PE: ${symbol}`);
  const data = await getJson(
    'https://legulegu.com/api/stockdata/index-basic-pe',
    'https://legulegu.com/stockdata/sz50-ttm-lyr',
    { indexCode },
  );
  const rows = (data?.data ?? []) as Array<Record<string, unknown>>;
  const out: Array<{ date: string; pe: number }> = [];
  for (const r of rows) {
    const date = toDateIso(r.date);
    const pe = Number(r.addTtmPe);
    if (!date || !Number.isFinite(pe)) continue;
    out.push({ date, pe });
  }
  return out;
}

/** 指数市净率（滚动/加权口径对齐 akshare「市净率」列）。 */
export async function fetchIndexPbLg(symbol: string): Promise<Array<{ date: string; pb: number }>> {
  const indexCode = INDEX_PE_MAP[symbol];
  if (!indexCode) throw new Error(`不支持的指数 PB: ${symbol}`);
  const data = await getJson(
    'https://legulegu.com/api/stockdata/index-basic-pb',
    'https://legulegu.com/stockdata/zz500-ttm-lyr',
    { indexCode },
  );
  const rows = (data?.data ?? []) as Array<Record<string, unknown>>;
  const out: Array<{ date: string; pb: number }> = [];
  for (const r of rows) {
    const date = toDateIso(r.date);
    // akshare stock_index_pb_lg: addPb=市净率, pb=等权市净率, middlePb=中位数
    const pb = Number(r.addPb ?? r.addTtmPb);
    if (!date || !Number.isFinite(pb)) continue;
    out.push({ date, pb });
  }
  return out;
}

const MARKET_ID: Record<string, string> = { 科创版: '7', 创业板: '4' };

export async function fetchMarketPeLg(symbol: string): Promise<Array<{ date: string; pe: number }>> {
  if (symbol === '科创版') {
    const data = await getJson(
      'https://legulegu.com/api/stockdata/get-ke-chuang-ban-pe',
      'https://legulegu.com/stockdata/ke-chuang-ban-pe',
      {},
    );
    const rows = (data?.data ?? []) as Array<Record<string, unknown>>;
    const out: Array<{ date: string; pe: number }> = [];
    for (const r of rows) {
      const date = toDateIso(r.date);
      const pe = Number(r.pe);
      if (!date || !Number.isFinite(pe)) continue;
      out.push({ date, pe });
    }
    return out;
  }
  const marketId = MARKET_ID[symbol];
  if (!marketId) throw new Error(`不支持的市场 PE: ${symbol}`);
  const data = await getJson('https://legulegu.com/api/stock-data/market-pe', 'https://legulegu.com/stockdata/cybPE', {
    marketId,
  });
  const rows = (data?.data ?? []) as Array<Record<string, unknown>>;
  const out: Array<{ date: string; pe: number }> = [];
  for (const r of rows) {
    const date = toDateIso(r.date);
    const pe = Number(r.pe);
    if (!date || !Number.isFinite(pe)) continue;
    out.push({ date, pe });
  }
  return out;
}

export async function fetchMarketPbLg(symbol: string): Promise<Array<{ date: string; pb: number }>> {
  const indexCode = MARKET_ID[symbol];
  if (!indexCode) throw new Error(`不支持的市场 PB: ${symbol}`);
  // 科创版 PE 有专用 get-ke-chuang-ban-pe；PB 仍走 index-basic-pb（专用 PB 接口 404）
  const page =
    symbol === '科创版'
      ? 'https://legulegu.com/stockdata/ke-chuang-ban-pb'
      : 'https://legulegu.com/stockdata/cybPB';
  const data = await getJson('https://legulegu.com/api/stockdata/index-basic-pb', page, {
    indexCode,
  });
  const rows = (data?.data ?? []) as Array<Record<string, unknown>>;
  const out: Array<{ date: string; pb: number }> = [];
  for (const r of rows) {
    const date = toDateIso(r.date);
    // akshare stock_market_pb_lg: addPb=市净率
    const pb = Number(r.addPb ?? r.addTtmPb);
    if (!date || !Number.isFinite(pb)) continue;
    out.push({ date, pb });
  }
  return out;
}
