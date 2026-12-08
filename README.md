# Ting-Tools

这是我自用的一套 AI 工具，不是对外产品。用来按需取数、分析和生成页面，方便自己日常使用。

仓库：[https://github.com/Ting-Code/Ting-Tools](https://github.com/Ting-Code/Ting-Tools)

## 现有工具

- `stock-data`：公开市场取数和指标序列
- `stock-screener`：选股，以及基本面和估值分析
- `screen-pack`：生成 9:16 录屏页
- `speak-pack`：生成口播 / 跟读录屏页
- `english-pack`：自用英语跟读练习页（横版，一次一句）
- `platform-trends`：跨平台热榜（B站 / 微博 / 抖音）
- `interactive-pack`：互动离线 HTML（抖音 / B站 Toy / 小红书）

## 工作流

1. **分析**：先查 `tools/` 是否已有能力并直接调用；同一需求反复出现再封装，避免冗余工具。
2. **出一期**：用对应工具生成 HTML（数据 + 图表），写入 `episodes/<赛道>/YYYY-MM-DD_主题/`。
3. **约定**：见根目录 [`AGENTS.md`](AGENTS.md)。录屏 / 互动成片勿手写整页 HTML；`english-pack` 的可复用练习页不在此列。

```text
Ting-Tools/
├── AGENTS.md
├── episodes/<赛道>/YYYY-MM-DD_主题/
└── tools/
    ├── stock-data/
    ├── screen-pack/
    ├── speak-pack/
    ├── english-pack/
    ├── stock-screener/
    ├── platform-trends/
    └── interactive-pack/
```

### 示例

```bash
cd tools/screen-pack
pip install -r requirements.txt
pip install -r ../stock-data/requirements.txt
python scripts/generate_stock_html.py <名称或代码>
# -> episodes/<赛道>/YYYY-MM-DD_主题/index.html
```

跨平台热度（B站作品 / 微博热搜 / 抖音热词；默认只出数据摘要）：

```bash
cd tools/platform-trends
pip install -r requirements.txt
python scripts/analyze_trends.py
```

互动离线包（写入同一期 `episodes/<赛道>/YYYY-MM-DD_主题/`）：

```bash
cd tools/interactive-pack
python scripts/cli.py --platform common generate
  --content examples/sample.json
  --theme 今日热度速览 --date 2026-11-05 --niche finance
```

英语跟读练习（自用横版页，不写入期次目录）：

```bash
cd tools/english-pack
python scripts/generate_practice.py courses/frontend-workplace.json
python scripts/serve_practice.py --port 8781
```

## 统一 CLI

在仓库根目录可以用一个入口调用各工具，子命令只是转发到 `tools/` 下现有脚本，参数原样传递，不改生成口径和输出位置。原来的 `cd tools/<工具> && python scripts/...` 用法不变。

```bash
python -m ting_tools --help
python ting.py --help          # 等价的根目录启动器
python -m ting_tools screen --help
```

| 统一 CLI（仓库根） | 原命令 |
| --- | --- |
| `python -m ting_tools screen stock <名称或代码>` | `cd tools/screen-pack && python scripts/generate_stock_html.py <名称或代码>` |
| `python -m ting_tools screen etf` | `cd tools/screen-pack && python scripts/generate_etf_episode.py` |
| `python -m ting_tools screener analyze <名称或代码>` | `cd tools/stock-screener && python scripts/analyze_symbol.py <名称或代码>` |
| `python -m ting_tools screener div-yield` | `cd tools/stock-screener && python scripts/div_yield.py` |
| `python -m ting_tools screener etf-share` | `cd tools/stock-screener && python scripts/etf_market_share.py` |
| `python -m ting_tools screener run --config <配置>.yaml` | `cd tools/stock-screener && python scripts/run_screener.py --config <配置>.yaml` |
| `python -m ting_tools trends analyze` | `cd tools/platform-trends && python scripts/analyze_trends.py` |
| `python -m ting_tools interactive --platform common generate --content examples/sample.json ...` | `cd tools/interactive-pack && python scripts/cli.py --platform common generate --content examples/sample.json ...` |
| `python -m ting_tools speak generate examples/sample.json ...` | `cd tools/speak-pack && python scripts/generate_speak_html.py examples/sample.json ...` |
| `python -m ting_tools english generate courses/frontend-workplace.json` | `cd tools/english-pack && python scripts/generate_practice.py courses/frontend-workplace.json` |
| `python -m ting_tools english serve --port 8781` | `cd tools/english-pack && python scripts/serve_practice.py --port 8781` |

相对路径：先按当前目录找，找不到再按对应工具目录找，所以在仓库根写 `examples/sample.json`、`courses/frontend-workplace.json` 也能找到工具目录里的样例。`stock-data` 是取数库，没有独立脚本入口。

注意：`screen etf` 和 `screener etf-share` 对应的脚本不用 argparse，不带参数就会直接取数并写出结果；统一 CLI 对这两个子命令的 `--help` 只打印说明，不会执行脚本。

## TypeScript CLI（迁移中）

仓库根正在把统一入口迁到 TypeScript。**阶段 1 只提供脚手架和占位命令，不执行取数或生成**；已知子命令会提示「尚未迁移」。上面的 Python CLI（`python -m ting_tools` / `python ting.py`）和 `tools/` 下原命令都保留，仍可用。

需要 **Node.js 18 或更高**。本机若默认是 Node 16，可用已安装的 nvm 版本，例如：

```bash
nvm use 22.14.0
```

安装依赖并运行（在仓库根）：

```bash
npm install
npm run ting -- --help
npm run ting -- screen --help
npx ting --help
# 或：npx tsx src/cli.ts --help
```

退出码：`0` 帮助；`2` 未知工具/子命令；`3` 已知命令但尚未迁移到 TypeScript。

## TypeScript 迁移进度（对照 Python，不删旧实现）

| 阶段 | 状态 | 内容 |
| --- | --- | --- |
| 1 | 完成 | 根目录 TS 脚手架 + 统一 CLI |
| 2 | 完成 | stock-data：通达信 `.day`、gbbq.parquet 复权、日线对照 |
| 3 | 完成 | stock-screener 官方 PE/PB/股息率口径（读东财本地 parquet） |
| 4 | 进行中 | 已 TS：english/speak generate+serve、interactive、trends 离线、ETF 头部、股息率、指标/screener run（JSON+YAML）、valuation 单股/多股总览 HTML、低估值（只读 em_market）、录屏数据层。仍走 Python：screen-pack HTML（plotly，TS 需 --out）、ETF HTML/份额、trends 抓取、港股 PE、em_market 网络 sync |
| 5 | 进行中 | 文档与弃用说明推进中；Python 全部保留作对照，勿删；正式 episodes 勿用冒烟输出污染 |

需要 Node.js ≥ 18（可用 `nvm use 22.14.0`）。

```bash
npm install
npm run typecheck
npm run compare:day
npm run compare:analysis
npm run compare:indicators
npm run compare:stock-snapshot
npx tsx src/stock-screener/scripts/run-screener.ts --config D:/tmp/smoke-screener.yaml --out D:/tmp/ting-screener-yaml
npx tsx src/stock-screener/scripts/analyze-symbol.ts 600519 --html --out D:/tmp/ting-valuation-smoke
npm run analyze:symbol -- 600519
npm run compare:etf-heads
npm run english:generate -- --out /tmp/ting-english-smoke
npm run speak:generate -- tools/speak-pack/examples/sample.json --out /tmp/ting-speak-smoke
npm run trends:compare        # trends analyze 离线样本 Python vs TS
npm run interactive:generate -- --content tools/interactive-pack/examples/sample.json --out /tmp/ting-interactive-smoke --no-zip
npm run interactive:validate -- /tmp/ting-interactive-smoke
npm run ting -- stock-data day 600519 --start 2024-01-02 --end 2024-01-04
npm run ting -- screener analyze 300750
```

Python 入口仍可用：`python -m ting_tools` / `python ting.py`，以及各 `tools/*/scripts/...`。

## 声明

- **生成数据仅供参考**，来自第三方公开源，可能滞后、缺失或有误；**不构成任何决策依据**，使用后果自负。
- **请勿滥用本项目**：不得用于商业售卖、违规营销、向他人提供决策指导或其它违法违规用途。作者不授权商用，不对他人使用后果负责。
- 第三方数据源与依赖库的条款以其官方为准。

## License

个人学习用途；未单独声明商用授权。维护：[@Ting-Code](https://github.com/Ting-Code)
