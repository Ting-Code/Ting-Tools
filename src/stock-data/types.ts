/** 日线一行（不复权或已复权后）。date 为 YYYY-MM-DD。 */
export interface DailyBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  amount: number;
}

/** gbbq category=1 除权除息事件（10 股口径字段与 Python 一致）。 */
export interface XdxrEvent {
  market: number;
  code: string;
  date: string;
  category: number;
  fenhong: number;
  peigujia: number;
  songzhuangu: number;
  peigu: number;
}

export type AdjustHow = 'qfq' | 'hfq' | 'bfq' | 'none';
