# Phase 9 — hard tails

## Done (pending smoke on BeyHui)
- `holdings.ts`：SSE ETF 份额 + board caps（+ SZSE xlsx 解析）
- `etf-ensure-weeks.ts`：对齐 `_ensure_weeks`；`etf-share --refresh` 默认走 TS
- `gbbq-native.ts`：pytdx 同款密钥解密；`compare-gbbq-native` 对照 parquet
- `legu.ts`：乐咕 token+CSRF 拉取骨架（指数/科创）

## Still Python
- 深市 szse 历史分段全量编排（`--python`）
- 乐咕若 CSRF/字段失败则继续 Python `etf_valuation`
- gbbq：默认仍 parquet；原生对照通过后可选用
