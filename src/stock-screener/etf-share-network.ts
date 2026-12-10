/**
 * ETF 周份额外网补齐边界。
 * TS：ensureWeeks（沪市+caps）+ ensureSzse（深市分段 CSV）。
 */
export const ETF_SHARE_NETWORK_STATUS = {
  migrated: 'full',
  offline: 'src/stock-screener/etf-share-offline.ts',
  tsRefresh: 'etf-ensure-weeks + etf-ensure-szse',
  note: '--refresh 走 TypeScript（沪+深），不再回退 Python。',
} as const;
