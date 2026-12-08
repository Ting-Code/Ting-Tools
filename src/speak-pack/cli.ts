import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeSpeakEpisode } from './generate.js';
import { speakServeMain } from './serve.js';

function generateMain(args: string[]): number {
  if (args.includes('-h') || args.includes('--help') || !args.length) {
    console.log('用法: speak generate <稿件.json> [--theme ...] [--date YYYY-MM-DD] [--niche ...] [--out 目录]');
    console.log('测试请加 --out <临时目录>，避免写入正式 episodes。');
    return args.includes('-h') || args.includes('--help') ? 0 : 2;
  }
  let jsonPath = '';
  let theme: string | undefined;
  let date: string | undefined;
  let niche: string | undefined;
  let title: string | undefined;
  let subtitle: string | undefined;
  let outDir: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--theme') theme = args[++i];
    else if (a === '--date') date = args[++i];
    else if (a === '--niche') niche = args[++i];
    else if (a === '--title') title = args[++i];
    else if (a === '--subtitle') subtitle = args[++i];
    else if (a === '--out') outDir = args[++i];
    else if (!a.startsWith('-') && !jsonPath) jsonPath = a;
  }
  if (!jsonPath) {
    console.error('缺少稿件 JSON');
    return 2;
  }
  try {
    const htmlPath = writeSpeakEpisode({ jsonPath, theme, date, niche, title, subtitle, outDir });
    console.log(htmlPath);
    return 0;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

function main(argv: string[]): number {
  const cmd = argv[0];
  if (cmd === 'serve') return speakServeMain(argv);
  if (cmd === 'generate') return generateMain(argv.slice(1));
  if (cmd === '-h' || cmd === '--help') {
    console.log('用法: speak <generate|serve> ...');
    return 0;
  }
  // 兼容旧用法：speak <稿件.json>
  return generateMain(argv);
}

const self = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (self.toLowerCase() === invoked.toLowerCase()) {
  process.exitCode = main(process.argv.slice(2));
}

export { main as speakCliMain };
