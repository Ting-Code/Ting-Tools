/**
 * 东财接口直连（不经 akshare）：A 股利润表/资产负债表/分红、港股三大表行项目、HKDCNYC、全市场主要指标。
 */
import { code6, hkCode5, isHk, toExchange } from './codes.js';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

async function getJson(url: string, params?: Record<string, string>, tries = 3): Promise<any> {
  const qs = params ? `?${new URLSearchParams(params)}` : '';
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url + qs, { headers: { 'User-Agent': UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      return await res.json();
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 400 * 2 ** i));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/** SH600519 / SZ000100 / BJ920000 */
export function emSymbol(code: string): string {
  const digits = code6(code);
  const ex = toExchange(digits);
  if (ex.startsWith('sh')) return `SH${digits}`;
  if (ex.startsWith('bj')) return `BJ${digits}`;
  return `SZ${digits}`;
}

export async function fetchCompanyType(symbol: string): Promise<string> {
  const url = 'https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/Index';
  const res = await fetch(`${url}?type=web&code=${symbol.toLowerCase()}`, {
    headers: { 'User-Agent': UA },
  });
  if (!res.ok) throw new Error(`companyType HTTP ${res.status}`);
  const html = await res.text();
  const m =
    html.match(/id=["']hidctype["'][^>]*value=["']([^"']+)["']/i) ||
    html.match(/value=["']([^"']+)["'][^>]*id=["']hidctype["']/i);
  if (!m) throw new Error(`未找到 hidctype: ${symbol}`);
  return m[1]!;
}

async function fetchReportDates(
  kind: 'lrb' | 'zcfzb',
  symbol: string,
  companyType: string,
): Promise<string[]> {
  const url = `https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/${kind}DateAjaxNew`;
  const js = await getJson(url, {
    companyType,
    reportDateType: '0',
    code: symbol,
  });
  const rows = js?.data || [];
  return rows
    .map((r: any) => String(r.REPORT_DATE || '').slice(0, 10))
    .filter((d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d));
}

async function fetchReportChunks(
  kind: 'lrb' | 'zcfzb',
  symbol: string,
  companyType: string,
  dates: string[],
): Promise<Record<string, unknown>[]> {
  const ajax = kind === 'lrb' ? 'lrbAjaxNew' : 'zcfzbAjaxNew';
  const url = `https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/${ajax}`;
  const out: Record<string, unknown>[] = [];
  for (let i = 0; i < dates.length; i += 5) {
    const chunk = dates.slice(i, i + 5).join(',');
    const js = await getJson(url, {
      companyType,
      reportDateType: '0',
      reportType: '1',
      code: symbol,
      dates: chunk,
    });
    if (!js || !('data' in js) || !js.data) break;
    out.push(...js.data);
  }
  return out;
}

export async function fetchProfitSheetEm(code: string): Promise<Record<string, unknown>[]> {
  const symbol = emSymbol(code);
  const companyType = await fetchCompanyType(symbol);
  const dates = await fetchReportDates('lrb', symbol, companyType);
  if (!dates.length) return [];
  return fetchReportChunks('lrb', symbol, companyType, dates);
}

export async function fetchBalanceSheetEm(code: string): Promise<Record<string, unknown>[]> {
  const symbol = emSymbol(code);
  const companyType = await fetchCompanyType(symbol);
  const dates = await fetchReportDates('zcfzb', symbol, companyType);
  if (!dates.length) return [];
  return fetchReportChunks('zcfzb', symbol, companyType, dates);
}

/** 单只分红送配详情（原始行）。 */
export async function fetchFhpsDetailEm(code: string): Promise<Record<string, unknown>[]> {
  const symbol = code6(code);
  const url = 'https://datacenter-web.eastmoney.com/api/data/v1/get';
  const out: Record<string, unknown>[] = [];
  let page = 1;
  let pages = 1;
  while (page <= pages) {
    const js = await getJson(url, {
      sortColumns: 'REPORT_DATE',
      sortTypes: '-1',
      pageSize: '500',
      pageNumber: String(page),
      reportName: 'RPT_SHAREBONUS_DET',
      columns: 'ALL',
      quoteColumns: '',
      js: '{"data":(x),"pages":(tp)}',
      source: 'WEB',
      client: 'WEB',
      filter: `(SECURITY_CODE="${symbol}")`,
    });
    const result = js?.result || {};
    pages = Number(result.pages || 1);
    const data = result.data || [];
    out.push(...data);
    if (!data.length) break;
    page++;
  }
  return out;
}

/** 某一报告期全市场分红送配。date=YYYYMMDD */
export async function fetchFhpsPeriodEm(dateYmd: string): Promise<Record<string, unknown>[]> {
  const day = `${dateYmd.slice(0, 4)}-${dateYmd.slice(4, 6)}-${dateYmd.slice(6, 8)}`;
  const url = 'https://datacenter-web.eastmoney.com/api/data/v1/get';
  const out: Record<string, unknown>[] = [];
  let page = 1;
  let pages = 1;
  while (page <= pages) {
    const js = await getJson(url, {
      sortColumns: 'PLAN_NOTICE_DATE',
      sortTypes: '-1',
      pageSize: '500',
      pageNumber: String(page),
      reportName: 'RPT_SHAREBONUS_DET',
      columns: 'ALL',
      quoteColumns: '',
      js: '{"data":(x),"pages":(tp)}',
      source: 'WEB',
      client: 'WEB',
      filter: `(REPORT_DATE='${day}')`,
    });
    const result = js?.result || {};
    pages = Number(result.pages || 1);
    const data = result.data || [];
    out.push(...data);
    if (!data.length) break;
    page++;
    if (page > 80) break;
  }
  return out;
}

async function hkReportList(stock5: string): Promise<Array<Record<string, unknown>>> {
  const url = 'https://datacenter.eastmoney.com/securities/api/data/v1/get';
  const js = await getJson(url, {
    reportName: 'RPT_CUSTOM_HKSK_APPFN_CASHFLOW_SUMMARY',
    columns:
      'SECUCODE,SECURITY_CODE,SECURITY_NAME_ABBR,START_DATE,REPORT_DATE,FISCAL_YEAR,CURRENCY,ACCOUNT_STANDARD,REPORT_TYPE',
    quoteColumns: '',
    filter: `(SECUCODE="${stock5}.HK")`,
    source: 'F10',
    client: 'PC',
    v: '02092616586970355',
  });
  const data = js?.result?.data || [];
  if (!data.length) throw new Error(`港股财务摘要无数据: ${stock5}`);
  const list = data[0]?.REPORT_LIST;
  if (!Array.isArray(list)) throw new Error(`港股财务摘要格式异常: ${stock5}`);
  return list;
}

export async function fetchHkReportEm(
  code: string,
  symbol: '利润表' | '资产负债表',
): Promise<Record<string, unknown>[]> {
  const stock5 = hkCode5(code);
  const list = await hkReportList(stock5);
  const yearList = list.map((r) => String(r.REPORT_DATE || '').split(' ')[0]).filter(Boolean);
  if (!yearList.length) return [];
  const reportName = symbol === '利润表' ? 'RPT_HKF10_FN_INCOME_PC' : 'RPT_HKF10_FN_BALANCE_PC';
  const url = 'https://datacenter.eastmoney.com/securities/api/data/v1/get';
  const js = await getJson(url, {
    reportName,
    columns:
      'SECUCODE,SECURITY_CODE,SECURITY_NAME_ABBR,ORG_CODE,REPORT_DATE,DATE_TYPE_CODE,FISCAL_YEAR,STD_ITEM_CODE,STD_ITEM_NAME,AMOUNT,STD_REPORT_DATE',
    quoteColumns: '',
    filter: `(SECUCODE="${stock5}.HK")(REPORT_DATE in ('${yearList.join("','")}'))`,
    pageNumber: '1',
    pageSize: '',
    sortTypes: '-1,1',
    sortColumns: 'REPORT_DATE,STD_ITEM_CODE',
    source: 'F10',
    client: 'PC',
  });
  return js?.result?.data || [];
}

/** 港币人民币中间价历史。secid=120.HKDCNYC */
export async function fetchFxHkdcnycEm(): Promise<Array<{ date: string; cny_per_hkd: number }>> {
  const url = 'https://push2his.eastmoney.com/api/qt/stock/kline/get';
  const js = await getJson(url, {
    secid: '120.HKDCNYC',
    klt: '101',
    fqt: '1',
    lmt: '50000',
    end: '20500000',
    iscca: '1',
    fields1: 'f1,f2,f3,f4,f5,f6,f7,f8',
    fields2: 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64',
    ut: 'f057cbcbce2a86e2866ab8877db1d059',
    forcect: '1',
  });
  const klines: string[] = js?.data?.klines || [];
  const out: Array<{ date: string; cny_per_hkd: number }> = [];
  for (const line of klines) {
    const parts = line.split(',');
    const date = parts[0];
    const close = Number(parts[2]);
    if (!date || !Number.isFinite(close)) continue;
    out.push({ date, cny_per_hkd: close });
  }
  return out;
}

export const MARKET_KEEP = [
  'SECURITY_CODE',
  'SECURITY_NAME_ABBR',
  'REPORT_DATE',
  'NOTICE_DATE',
  'KCFJCXSYJLR',
  'PARENTNETPROFIT',
  'TOTALOPERATEREVE',
  'BPS',
  'TOTAL_SHARE',
  'A_FREE_SHARE',
] as const;

/** 全市场主要指标一季。reportDate ISO。 */
export async function fetchMarketMainQuarterEm(
  reportDate: string,
  pageSize = 500,
): Promise<Record<string, unknown>[]> {
  const day = reportDate.slice(0, 10);
  const filt = `(REPORT_DATE='${day}')(SECURITY_TYPE_CODE in ("058001001","058001008"))`;
  const url = 'https://datacenter.eastmoney.com/securities/api/data/get';
  const rows: Record<string, unknown>[] = [];
  let page = 1;
  let total: number | null = null;
  while (true) {
    const js = await getJson(url, {
      type: 'RPT_F10_FINANCE_MAINFINADATA',
      sty: 'ALL',
      filter: filt,
      p: String(page),
      ps: String(pageSize),
      sr: '-1',
      st: 'SECURITY_CODE',
      source: 'HSF10',
      client: 'PC',
    });
    const result = js?.result || {};
    const data = result.data || [];
    if (!data.length) break;
    rows.push(...data);
    total = result.count != null ? Number(result.count) : total;
    if (total != null && rows.length >= total) break;
    page++;
    if (page > 80) break;
  }
  return rows.map((r) => {
    const out: Record<string, unknown> = {};
    for (const k of MARKET_KEEP) if (k in r) out[k] = (r as any)[k];
    return out;
  });
}

export { isHk };
