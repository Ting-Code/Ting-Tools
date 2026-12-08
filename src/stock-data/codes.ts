/** 代码辅助：与 Python codes.py 对齐的本地部分（不含 akshare 联网查名）。 */

const NAME_TO_CODE: Record<string, string> = {
  宁德时代: '300750',
  catl: '300750',
  贵州茅台: '600519',
  茅台: '600519',
  五粮液: '000858',
  招商银行: '600036',
  平安银行: '000001',
  中国平安: '601318',
  比亚迪: '002594',
  隆基绿能: '601012',
  中芯国际: '688981',
  药明康德: '603259',
  腾讯控股: '00700.HK',
  腾讯: '00700.HK',
};

export function isHk(code: string): boolean {
  return String(code).trim().toUpperCase().endsWith('.HK');
}

export function hkCode5(code: string): string {
  let s = String(code).trim().toUpperCase();
  if (s.endsWith('.HK')) s = s.slice(0, -3);
  const digits = s.replace(/\D/g, '');
  if (!digits || digits.length > 5) throw new Error(`无效港股代码: ${code}`);
  return digits.padStart(5, '0');
}

export function hkSymbol(code: string): string {
  return `${hkCode5(code)}.HK`;
}

export function toExchange(code: string): string {
  if (isHk(code)) return `hk.${hkCode5(code)}`;
  const digits = String(code).replace(/\D/g, '');
  if (digits.length !== 6) throw new Error(`无效代码: ${code}`);
  if (digits.startsWith('92')) return `bj.${digits}`;
  if (/^[569]/.test(digits)) return `sh.${digits}`;
  if (/^[48]/.test(digits)) return `bj.${digits}`;
  return `sz.${digits}`;
}

export function code6(code: string): string {
  const digits = String(code).replace(/\D/g, '');
  return digits.length >= 6 ? digits.slice(-6) : digits;
}

/** 仅处理 6 位代码、港股代码、NAME_TO_CODE；本地简称扫描留给后续。 */
export function resolveCodeBasic(query: string): { code: string; display: string } {
  const q = query.trim();
  if (!q) throw new Error('名称或代码不能为空');
  const lower = q.toLowerCase();
  if (lower in NAME_TO_CODE) return { code: NAME_TO_CODE[lower]!, display: q };
  if (q in NAME_TO_CODE) return { code: NAME_TO_CODE[q]!, display: q };
  if (q.toUpperCase().endsWith('.HK')) return { code: hkSymbol(q), display: q };
  const digits = q.replace(/\D/g, '');
  if (digits.length === 6 && !q.toUpperCase().endsWith('.HK')) return { code: digits, display: q };
  if (q.trim().toUpperCase().replace(/\s/g, '') === digits && digits.length === 5) {
    return { code: hkSymbol(digits), display: q };
  }
  throw new Error(
    `无法识别: ${query}。请改用 6 位 A 股代码或港股 00700/00700.HK（阶段 2 尚未迁本地简称/akshare 查名）。`,
  );
}
