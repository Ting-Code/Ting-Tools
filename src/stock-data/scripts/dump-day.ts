/**
 * 只读摘要：打印某标的通达信日线头尾几行（不复权）。
 *   npx tsx src/stock-data/scripts/dump-day.ts 600519
 *   npx tsx src/stock-data/scripts/dump-day.ts 600519 --start 2024-01-01 --end 2024-01-10
 */
import { dayFilePath, fetchTdxDaily } from "../index.js";
import { tdxRoot, tdxVipdoc } from "../paths.js";

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i >= 0 && i + 1 < args.length) return args[i + 1];
  return undefined;
}

function main(): number {
  const args = process.argv.slice(2);
  const code = args.find((a) => !a.startsWith("-"));
  if (!code || args.includes("-h") || args.includes("--help")) {
    console.log("用法: npx tsx src/stock-data/scripts/dump-day.ts <代码> [--start YYYY-MM-DD] [--end YYYY-MM-DD]");
    return 0;
  }
  const start = argValue(args, "--start") ?? null;
  const end = argValue(args, "--end") ?? null;
  console.log(`tdxRoot=${tdxRoot()}`);
  console.log(`vipdoc=${tdxVipdoc()}`);
  console.log(`dayFile=${dayFilePath(code)}`);
  const bars = fetchTdxDaily(code, { startDate: start, endDate: end });
  console.log(`rows=${bars.length}`);
  const head = bars.slice(0, 3);
  const tail = bars.slice(-3);
  console.log("head:", JSON.stringify(head, null, 2));
  if (bars.length > 6) console.log("...");
  console.log("tail:", JSON.stringify(tail, null, 2));
  return 0;
}

process.exitCode = main();
