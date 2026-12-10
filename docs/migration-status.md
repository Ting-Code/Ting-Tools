# Ting-Tools TypeScript 迁移表（2026-12-09 Asia/Singapore）

| 区域 | 能力 | TS 状态 | 备注 |
|------|------|---------|------|
| stock-data | 通达信 day / 复权 | migrated | — |
| stock-data | gbbq 解密 | migrated | 默认 native；`TDX_GBBQ_SOURCE=parquet` 可读旧缓存 |
| stock-data | 东财 A/HK 财报+分红+FX+em_market | migrated | `stock-data sync-em` 直连东财写 parquet（hyparquet-writer） |
| screener | analyze PE/PB（A+HK）/ valuation-group | migrated | — |
| screener | div-yield / run / low-val | migrated | `--refresh-financials` → TS sync em_market |
| screener | etf-share | migrated | `--refresh` 仅 TS（已去 `--python`） |
| screen | stock / etf 9:16 | migrated | — |
| screen | sector / hstech / splice-etf | migrated | 旁路录屏脚本 |
| trends | analyze / fetch / 9:16 HTML | migrated | — |
| english / speak / interactive | generate/serve/pack | migrated | — |

## 边界摘要
- **外网补 ETF 周份额**：TS `ensureWeeks` + `ensureSzse`
- **乐咕板块 PE/PB**：TS `legu.ts` / `refresh-board-valuation`
- **原生 gbbq**：默认 `gbbq-native.ts`
- **Python**：运行时已移除；源文件删除（本迁移）
