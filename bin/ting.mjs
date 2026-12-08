#!/usr/bin/env node
// `npx ting ...` / `ting ...` 启动器：用本地 tsx 运行 src/cli.ts（需要 Node >= 18）。
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));

let tsxCli;
try {
  tsxCli = require.resolve("tsx/cli");
} catch {
  console.error("找不到 tsx：请先在仓库根运行 npm install");
  process.exit(1);
}
const entry = path.join(here, "..", "src", "cli.ts");
const result = spawnSync(process.execPath, [tsxCli, entry, ...process.argv.slice(2)], {
  stdio: "inherit",
});
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
