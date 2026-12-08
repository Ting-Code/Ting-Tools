# Ting-Tools TypeScript 迁移表（2026-12-08 Asia/Singapore）

| 区域 | 能力 | TS 状态 | 刻意保留 Python |
|------|------|---------|-----------------|
| stock-data | 通达信 day / compare / 复权 | migrated | — |
| stock-data | gbbq 解密 | parquet 默认；`gbbq-native` 可对照 | `load_gbbq` 仍可写 parquet |
| stock-data | 东财 A/HK 财报+FX 缓存读 | migrated | refresh/sync 网络 |
| screener | analyze PE/PB（A+HK） | migrated | 多股总览页 |
| screener | div-yield / run / low-val(cache) | migrated | low-val `--refresh` |
| screener | etf-share 离线页 | migrated | 深市 szse 全量 `--python` |
| screen | stock 9:16 | migrated | — |
| screen | etf 9:16 | migrated（离线份额+估值缓存） | 乐咕估值拉取；外网补周 |
| trends | analyze / fetch | migrated | — |
| english / speak / interactive | generate/serve/pack | migrated | — |

## 边界摘要
- **外网补 ETF 周份额**：默认 TS `ensureWeeks`（SSE+caps）；深市历史 CSV / 全量编排 `--python`
- **乐咕板块 PE/PB**：TS `legu.ts` 可试拉；失败则 Python `etf_valuation`；页面仍可读 cache
- **原生 gbbq**：`gbbq-native.ts`；默认加载仍 parquet，对照脚本 `compare-gbbq-native`
