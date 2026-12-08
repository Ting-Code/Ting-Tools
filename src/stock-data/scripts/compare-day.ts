/**
 * 对照测试：同一标的、同一区间，Python fetch_daily / fetch_tdx_daily vs TypeScript。
 *
 * 用法（仓库根，Node >= 18）：
 *   npx tsx src/stock-data/scripts/compare-day.ts
 *   npx tsx src/stock-data/scripts/compare-day.ts 600519 300750
 *   npm run compare:day
 *
 * 不写 episodes，不改通达信目录；Python 只读导出 JSON 到 stdout。
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findRepoRoot } from "../../shared/paths.js";
import { fetchDaily, fetchTdxDaily } from "../index.js";
import type { DailyBar } from "../types.js";

const DEFAULT_CODES = ["600519", "300750"];
const START = "2024-01-01";
const END = "2024-01-31";
const QFQ_START = "2024-06-01";
const QFQ_END = "2024-07-15";

const OHLC_EPS = 1e-9;
const QFQ_EPS = 1e-7;
const AMOUNT_EPS = 1e-1;

interface Diff {
  field: string;
  date: string;
  py: number | string;
  ts: number | string;
  delta?: number;
}

function nearly(a: number, b: number, eps: number): boolean {
  if (Object.is(a, b)) return true;
  const d = Math.abs(a - b);
  if (d <= eps) return true;
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return d / scale <= eps;
}

function compareBars(
  label: string,
  py: DailyBar[],
  ts: DailyBar[],
  eps: { ohlc: number; amount: number },
): Diff[] {
  const diffs: Diff[] = [];
  if (py.length !== ts.length) {
    diffs.push({ field: "rows", date: "-", py: py.length, ts: ts.length, delta: ts.length - py.length });
    return diffs;
  }
  for (let i = 0; i < py.length; i++) {
    const p = py[i]!;
    const t = ts[i]!;
    if (p.date !== t.date) {
      diffs.push({ field: "date", date: String(i), py: p.date, ts: t.date });
      continue;
    }
    for (const f of ["open", "high", "low", "close"] as const) {
      if (!nearly(p[f], t[f], eps.ohlc)) {
        diffs.push({ field: f, date: p.date, py: p[f], ts: t[f], delta: t[f] - p[f] });
      }
    }
    if (!nearly(p.volume, t.volume, 0)) {
      diffs.push({ field: "volume", date: p.date, py: p.volume, ts: t.volume, delta: t.volume - p.volume });
    }
    if (!nearly(p.amount, t.amount, eps.amount)) {
      diffs.push({ field: "amount", date: p.date, py: p.amount, ts: t.amount, delta: t.amount - p.amount });
    }
  }
  if (diffs.length) {
    console.error(`[${label}] ${diffs.length} 处差异（仅显示前 12 条）：`);
    for (const d of diffs.slice(0, 12)) {
      console.error(
        `  ${d.date} ${d.field}: py=${d.py} ts=${d.ts}` + (d.delta != null ? ` delta=${d.delta}` : ""),
      );
    }
  } else {
    console.log(`[${label}] OK  rows=${py.length}`);
  }
  return diffs;
}

function pythonExport(repoRoot: string, codes: string[]): {
  bfq: Record<string, DailyBar[]>;
  qfq: Record<string, DailyBar[]>;
} {
  const repoPosix = repoRoot.replace(/\\/g, "/");
  const codesJson = JSON.stringify(codes);
  const py = [
    "import json, sys",
    "from pathlib import Path",
    `sys.path.insert(0, str(Path(r'${repoPosix}') / 'tools' / 'stock-data' / 'src'))`,
    "from market import fetch_daily",
    "from tdx_day import fetch_tdx_daily",
    `codes = ${codesJson}`,
    `start, end = '${START}', '${END}'`,
    `q_start, q_end = '${QFQ_START}', '${QFQ_END}'`,
    "def bars(df):",
    "    out = []",
    "    for _, r in df.iterrows():",
    "        out.append({",
    "            'date': r['date'].strftime('%Y-%m-%d'),",
    "            'open': float(r['open']),",
    "            'high': float(r['high']),",
    "            'low': float(r['low']),",
    "            'close': float(r['close']),",
    "            'volume': float(r['volume']),",
    "            'amount': float(r['amount']),",
    "        })",
    "    return out",
    "payload = {'bfq': {}, 'qfq': {}}",
    "for code in codes:",
    "    payload['bfq'][code] = bars(fetch_tdx_daily(code, start_date=start, end_date=end))",
    "    payload['qfq'][code] = bars(fetch_daily(code, start_date=q_start, end_date=q_end, adjust='qfq'))",
    "print(json.dumps(payload, ensure_ascii=False))",
  ].join("\n");

  const r = spawnSync("python", ["-c", py], {
    encoding: "utf-8",
    maxBuffer: 32 * 1024 * 1024,
    cwd: repoRoot,
  });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error(`Python 导出失败，exit=${r.status}`);
  }
  return JSON.parse(r.stdout);
}

async function main(): Promise<number> {
  const codes = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const list = codes.length ? codes : DEFAULT_CODES;
  const repoRoot = findRepoRoot();
  console.log(`repo=${repoRoot}`);
  console.log(`codes=${list.join(",")}  bfq=${START}..${END}  qfq=${QFQ_START}..${QFQ_END}`);

  const gold = pythonExport(repoRoot, list);
  let failed = 0;

  for (const code of list) {
    const tsBfq = fetchTdxDaily(code, { startDate: START, endDate: END });
    const d1 = compareBars(`${code} bfq`, gold.bfq[code] ?? [], tsBfq, {
      ohlc: OHLC_EPS,
      amount: AMOUNT_EPS,
    });
    if (d1.length) failed++;

    const tsQfq = await fetchDaily(code, {
      startDate: QFQ_START,
      endDate: QFQ_END,
      adjust: "qfq",
    });
    const d2 = compareBars(`${code} qfq`, gold.qfq[code] ?? [], tsQfq, {
      ohlc: QFQ_EPS,
      amount: AMOUNT_EPS,
    });
    if (d2.length) failed++;
  }

  if (failed) {
    console.error(`\n对照失败：${failed} 组`);
    return 1;
  }
  console.log("\n全部对照通过");
  return 0;
}

const self = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (self.toLowerCase() === invoked.toLowerCase()) {
  main().then((code) => {
    process.exitCode = code;
  });
}
