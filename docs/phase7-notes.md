# Phase 7 notes (2026-12-08 Asia/Singapore)

## Confirmed migrated
- HK PE/PB full path: `em-cache` reads `em_hk_profit` / `em_hk_balance` + `em_fx/HKDCNYC`; `analysis` implies SHARE_CAPITAL from BASIC_EPS, FX-converts price for PE/PB, null div-yield; `analyze-symbol` supports 00700 etc.
- ETF HTML + share offline: `etf-share-offline` + `etf-page` + `generate-etf-share-offline` (weeks/szse + tdx only). HEAD_RATIO=0.02 / HEAD_LIMIT=8 unchanged.
- gbbq: still parquet path; native decrypt marked TODO in `gbbq.ts`.

## Still not migrated / deferred
- ETF network refresh (`_ensure_weeks` / SSE+SZSE live fetch) — keep Python.
- Native gbbq decrypt — TODO.
- screen-pack ETF 9:16 page (`screen etf`) — still Python.
- Full-market low-val / HTML byte-compare polish — spare capacity.

## Smoke
- `npx tsx src/stock-screener/scripts/compare-hk-pe.ts 00700 --out D:\tmp\ting-hk-pe-compare`
- `npx tsx src/stock-screener/scripts/generate-etf-share-offline.ts --out D:\tmp\ting-etf-share-smoke`
- `npx tsc --noEmit`
