import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 共享路径：仓库根解析与 episodes / cache 目录约定（见根目录 AGENTS.md）。
 * 后续阶段（stock-data、页面生成等）统一从这里取路径。
 */

function isDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/** 仓库根的标志：同时存在 AGENTS.md、ting_tools/ 或 tools/。 */
function looksLikeRepoRoot(dir: string): boolean {
  return (
    fs.existsSync(path.join(dir, "AGENTS.md")) &&
    (isDir(path.join(dir, "tools")) || isDir(path.join(dir, "ting_tools")))
  );
}

function walkUp(start: string): string | null {
  let dir = path.resolve(start);
  for (;;) {
    if (looksLikeRepoRoot(dir)) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * 解析仓库根：
 * 1. 环境变量 TING_TOOLS_ROOT（显式指定时优先）
 * 2. 从本模块所在目录向上找
 * 3. 从当前工作目录向上找
 */
export function findRepoRoot(startDir?: string): string {
  const env = process.env.TING_TOOLS_ROOT;
  if (env) {
    const resolved = path.resolve(env);
    if (looksLikeRepoRoot(resolved)) return resolved;
    throw new Error(`TING_TOOLS_ROOT 不是 Ting-Tools 仓库根: ${resolved}`);
  }
  const starts = startDir
    ? [startDir]
    : [path.dirname(fileURLToPath(import.meta.url)), process.cwd()];
  for (const s of starts) {
    const found = walkUp(s);
    if (found) return found;
  }
  throw new Error("找不到 Ting-Tools 仓库根（向上查找 AGENTS.md 与 tools/ 失败）");
}

export function toolsDir(repoRoot: string = findRepoRoot()): string {
  return path.join(repoRoot, "tools");
}

export function toolDir(tool: string, repoRoot: string = findRepoRoot()): string {
  return path.join(toolsDir(repoRoot), tool);
}

/** 成片：仓库根 episodes/ */
export function episodesRoot(repoRoot: string = findRepoRoot()): string {
  return path.join(repoRoot, "episodes");
}

/** 期次文件夹名：YYYY-MM-DD_主题 */
export function episodeName(date: string, theme: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`日期格式应为 YYYY-MM-DD: ${date}`);
  }
  const t = theme.trim();
  if (!t) throw new Error("主题不能为空");
  return `${date}_${t}`;
}

/** 成片目录：episodes/<赛道>/YYYY-MM-DD_主题/ */
export function episodeDir(
  niche: string,
  date: string,
  theme: string,
  repoRoot: string = findRepoRoot(),
): string {
  return path.join(episodesRoot(repoRoot), niche, episodeName(date, theme));
}

/** 分析/选股结果缓存：仓库根 cache/ */
export function cacheRoot(repoRoot: string = findRepoRoot()): string {
  return path.join(repoRoot, "cache");
}

/** 分析缓存目录：cache/<分析名>/（分析名通常与期次文件夹同名） */
export function cacheDir(name: string, repoRoot: string = findRepoRoot()): string {
  return path.join(cacheRoot(repoRoot), name);
}
