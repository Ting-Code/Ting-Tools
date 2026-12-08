/** 头部 ETF 名单规则（对齐 etf_share._select_heads；常量勿改）。 */
export const HEAD_RATIO = 0.02;
export const HEAD_LIMIT = 8;
export const PRICE_SCALE = 10.0;

export interface HeadCandidate {
  code: string;
  name?: string;
  aum: number;
  shares?: number;
}

/** 按持有规模降序；保留 ≥ 最大只 * HEAD_RATIO，最多 HEAD_LIMIT 只。 */
export function selectHeads(rows: HeadCandidate[]): HeadCandidate[] {
  const ranked = [...rows].sort((a, b) => b.aum - a.aum);
  if (!ranked.length) return [];
  const floor = ranked[0]!.aum * HEAD_RATIO;
  return ranked.filter((item) => item.aum >= floor).slice(0, HEAD_LIMIT);
}

/** 通达信基金日线按 3 位小数存、现读法按 2 位解析时的还原。 */
export function etfDisplayPrice(rawClose: number): number {
  return rawClose / PRICE_SCALE;
}
