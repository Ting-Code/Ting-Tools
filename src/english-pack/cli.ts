/**
 * english（TS）
 *   npx tsx src/english-pack/cli.ts generate [课程.json] [--out 目录]
 *   npx tsx src/english-pack/cli.ts serve [目录] [--port 8781] [--open]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepoRoot } from '../shared/paths.js';
import { CourseError } from './course.js';
import { writePractice } from './generate.js';
import { englishServeMain } from './serve.js';

function defaultCourse(repoRoot: string): string {
  return path.join(repoRoot, 'tools', 'english-pack', 'courses', 'frontend-workplace.json');
}

function defaultDest(repoRoot: string, courseId: string): string {
  return path.join(repoRoot, 'tools', 'english-pack', 'practice', courseId);
}

function generateMain(args: string[]): number {
  if (args.includes('-h') || args.includes('--help')) {
    console.log('用法: english generate [课程.json] [--out 目录]');
    return 0;
  }
  const repoRoot = findRepoRoot();
  let coursePath = defaultCourse(repoRoot);
  let outDir: string | null = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--out' && i + 1 < args.length) {
      outDir = args[++i]!;
      continue;
    }
    if (!a.startsWith('-')) coursePath = path.resolve(a);
  }
  try {
    const raw = JSON.parse(fs.readFileSync(coursePath, 'utf-8')) as { id?: string };
    const id = String(raw.id || 'course');
    const dest = outDir ? path.resolve(outDir) : defaultDest(repoRoot, id);
    const htmlPath = writePractice(coursePath, dest, repoRoot);
    console.log(htmlPath);
    return 0;
  } catch (err) {
    const msg = err instanceof CourseError || err instanceof Error ? err.message : String(err);
    console.error(msg);
    return 1;
  }
}

function main(argv: string[]): number {
  const cmd = argv[0];
  if (cmd === 'serve') return englishServeMain(argv);
  if (cmd === 'generate' || cmd == null || cmd.startsWith('-') || cmd.endsWith('.json')) {
    const args = cmd === 'generate' ? argv.slice(1) : argv;
    return generateMain(args);
  }
  if (cmd === '-h' || cmd === '--help') {
    console.log('用法: english <generate|serve> ...');
    return 0;
  }
  console.error(`未知子命令: english ${cmd}`);
  return 2;
}

const self = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (self.toLowerCase() === invoked.toLowerCase()) {
  process.exitCode = main(process.argv.slice(2));
}

export { main as englishCliMain };
