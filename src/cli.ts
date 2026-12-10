#!/usr/bin/env node
/**
 * Ting-Tools TypeScript 统一 CLI。
 * 退出码：0 帮助/成功；2 未知；其它为子进程码。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GROUPS, findGroup, type Group } from './commands.js';
import { findRepoRoot } from './shared/paths.js';

export const EXIT_OK = 0;
export const EXIT_UNKNOWN = 2;
export const EXIT_NOT_MIGRATED = 3;

const PROG = 'npm run ting --';
const HELP_FLAGS = new Set(['-h', '--help', 'help']);

function rootHelp(): string {
  const lines = [
    `用法: ${PROG} <工具> <子命令> [参数...]`,
    `      npx ting <工具> <子命令> [参数...]`,
    `      npx tsx src/cli.ts <工具> <子命令> [参数...]`,
    '',
    'Ting-Tools TypeScript 统一入口（已不再依赖 Python 运行时）。',
    '已实现：stock-data day/sync-em；screener analyze/valuation-group/run/div-yield/etf-share/low-valuation；screen stock/etf/sector/hstech/splice-etf；english/speak/interactive；trends analyze/fetch；gbbq 默认 native。',
    '',
    '工具:',
  ];
  const width = Math.max(...GROUPS.map((g) => g.name.length));
  for (const g of GROUPS) {
    lines.push(`  ${g.name.padEnd(width)}  ${g.summary}`);
    if (g.subcommands.length > 0) {
      const tags = g.subcommands.map((c) => `${c.name}*`).join(', ');
      lines.push(`  ${' '.repeat(width)}    子命令: ${tags}`);
    }
  }
  lines.push(
    '',
    '* 标记为 TypeScript 已实现。',
    '',
    `查看某个工具: ${PROG} <工具> --help`,
    `退出码: 0 帮助/成功；${EXIT_UNKNOWN} 未知`,
  );
  return lines.join('\n');
}

function groupHelp(g: Group): string {
  const lines = [`${g.name}: ${g.summary}`, ''];
  if (g.subcommands.length === 0) {
    lines.push(`用法: ${PROG} ${g.name} [参数...]`);
  } else {
    lines.push(`用法: ${PROG} ${g.name} <子命令> [参数...]`, '', '子命令:');
    const width = Math.max(...g.subcommands.map((c) => c.name.length));
    for (const c of g.subcommands) {
      lines.push(`  ${c.name.padEnd(width)}  ${c.summary} [TS]`);
    }
  }
  return lines.join('\n');
}

function notMigrated(command: string): number {
  console.error(`[错误] 未知或未实现命令：${command}`);
  return EXIT_UNKNOWN;
}

function runTsx(scriptRel: string, args: string[]): number {
  const root = findRepoRoot();
  const entry = path.join(root, scriptRel);
  const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  if (fs.existsSync(tsxCli)) {
    const r = spawnSync(process.execPath, [tsxCli, entry, ...args], {
      stdio: 'inherit',
      cwd: root,
      env: process.env,
    });
    if (!r.error) return r.status ?? 1;
  }
  const r2 = spawnSync(process.execPath, ['--import', 'tsx', entry, ...args], {
    stdio: 'inherit',
    cwd: root,
    env: process.env,
  });
  if (r2.error) {
    console.error(r2.error.message);
    return 1;
  }
  return r2.status ?? 1;
}

let globalArgs: string[] = [];

function runMigrated(group: string, sub: string, args: string[]): number | null {
  if (group === 'trends' && sub === 'analyze') {
    return runTsx('src/platform-trends/scripts/analyze-trends.ts', args);
  }
  if (group === 'trends' && sub === 'fetch') {
    return runTsx('src/platform-trends/scripts/fetch-trends.ts', args);
  }

  if (group === 'screen' && sub === 'stock') {
    return runTsx('src/screen-pack/scripts/generate-stock-html.ts', args);
  }
  if (group === 'screen' && sub === 'etf') {
    return runTsx('src/screen-pack/scripts/generate-etf-html.ts', args);
  }
  if (group === 'screen' && sub === 'sector') {
    return runTsx('src/screen-pack/scripts/generate-sector-analysis.ts', args);
  }
  if (group === 'screen' && sub === 'hstech') {
    return runTsx('src/screen-pack/scripts/generate-hstech-sector.ts', args);
  }
  if (group === 'screen' && sub === 'splice-etf') {
    return runTsx('src/screen-pack/scripts/splice-cn-hk-episode.ts', args);
  }

  if (group === 'english' && sub === 'serve') {
    return runTsx('src/english-pack/cli.ts', ['serve', ...args]);
  }
  if (group === 'speak' && sub === 'serve') {
    return runTsx('src/speak-pack/cli.ts', ['serve', ...args]);
  }
  if (group === 'screener' && sub === 'run') {
    return runTsx('src/stock-screener/scripts/run-screener.ts', args);
  }
  if (group === 'screener' && sub === 'div-yield') {
    return runTsx('src/stock-screener/scripts/div-yield.ts', args);
  }
  if (group === 'screener' && sub === 'low-valuation') {
    return runTsx('src/stock-screener/scripts/low-valuation.ts', args);
  }
  if (group === 'screener' && sub === 'valuation-group') {
    return runTsx('src/stock-screener/scripts/generate-valuation-group.ts', args);
  }

  if (group === 'interactive' && ['specs', 'validate', 'generate', 'pack'].includes(sub)) {
    return runTsx('src/interactive-pack/cli.ts', [...globalArgs, sub, ...args]);
  }

  if (group === 'english' && sub === 'generate') {
    return runTsx('src/english-pack/cli.ts', ['generate', ...args]);
  }
  if (group === 'speak' && sub === 'generate') {
    return runTsx('src/speak-pack/cli.ts', ['generate', ...args]);
  }

  if (group === 'stock-data' && sub === 'day') {
    return runTsx('src/stock-data/scripts/dump-day.ts', args);
  }
  if (group === 'stock-data' && sub === 'sync-em') {
    return runTsx('src/stock-data/scripts/sync-em.ts', args);
  }
  if (group === 'screener' && sub === 'analyze') {
    return runTsx('src/stock-screener/scripts/analyze-symbol.ts', args);
  }
  if (group === 'screener' && sub === 'etf-share') {
    if (args.includes('--refresh')) {
      return runTsx(
        'src/stock-screener/scripts/etf-share-refresh.ts',
        args.filter((a) => a !== '--refresh'),
      );
    }
    return runTsx('src/stock-screener/scripts/generate-etf-share-offline.ts', args);
  }

  return null;
}

export function main(argv: string[] = process.argv.slice(2)): number {
  if (argv.length === 0 || (argv.length === 1 && HELP_FLAGS.has(argv[0]!))) {
    console.log(rootHelp());
    return EXIT_OK;
  }

  const group = findGroup(argv[0]!);
  if (!group) {
    console.error(`未知工具: ${argv[0]}\n`);
    console.error(rootHelp());
    return EXIT_UNKNOWN;
  }
  let rest = argv.slice(1);

  globalArgs = [];
  if (group.name === 'interactive') {
    const kept: string[] = [];
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i]!;
      if (a === '--platform' && i + 1 < rest.length) {
        globalArgs.push(a, rest[i + 1]!);
        i++;
        continue;
      }
      if (a.startsWith('--platform=')) {
        globalArgs.push(a);
        continue;
      }
      kept.push(a);
    }
    rest = kept;
  }

  if (group.subcommands.length === 0) {
    if (rest.length === 1 && HELP_FLAGS.has(rest[0]!)) {
      console.log(groupHelp(group));
      return EXIT_OK;
    }
    return notMigrated(group.name);
  }

  if (rest.length === 0 || HELP_FLAGS.has(rest[0]!)) {
    console.log(groupHelp(group));
    return EXIT_OK;
  }

  const sub = group.subcommands.find((c) => c.name === rest[0]);
  if (!sub) {
    console.error(`未知子命令: ${group.name} ${rest[0]}\n`);
    console.error(groupHelp(group));
    return EXIT_UNKNOWN;
  }
  const forwarded = rest.slice(1);
  const migrated = runMigrated(group.name, sub.name, forwarded);
  if (migrated != null) return migrated;
  return notMigrated(`${group.name} ${sub.name}`);
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    const self = path.resolve(fileURLToPath(import.meta.url));
    const invoked = path.resolve(entry);
    return self.toLowerCase() === invoked.toLowerCase();
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  process.exitCode = main();
}
