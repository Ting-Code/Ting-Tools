/**
 * interactive（TS）离线互动包。
 *   npx tsx src/interactive-pack/cli.ts [--platform common|douyin|bilibili|xhs] specs
 *   npx tsx src/interactive-pack/cli.ts [--platform ...] validate <目录>
 *   npx tsx src/interactive-pack/cli.ts [--platform ...] generate --content <内容.json> --out <临时目录> [--single] [--no-zip]
 *   npx tsx src/interactive-pack/cli.ts [--platform ...] pack <目录> --zip <out.zip>
 * 不带 --out 的 generate 会写 episodes/，TS 版要求显式 --out，避免误写正式 episodes。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, loadContentFile } from './generate.js';
import { buildZip, PackError } from './pack.js';
import { PLATFORMS, loadSpecs } from './specs.js';
import { formatReport, validateDir } from './validate.js';

function usage(): string {
  return [
    '用法: interactive [--platform common|douyin|bilibili|xhs] <specs|validate|generate|pack> ...',
    '  specs',
    '  validate <目录>',
    '  generate --content <内容.json> --out <目录> [--single] [--no-zip] [--zip 路径] [--force]',
    '  pack <目录> --zip <out.zip> [--force]',
    '注意: TS 版 generate 必须显式 --out，不会自动写入 episodes/。',
  ].join('\n');
}

export function interactiveCliMain(argv: string[]): number {
  let platform = 'common';
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--platform') platform = argv[++i] ?? 'common';
    else if (a.startsWith('--platform=')) platform = a.slice('--platform='.length);
    else rest.push(a);
  }
  const allowed = new Set<string>(['common', ...PLATFORMS]);
  if (!allowed.has(platform)) {
    console.error(`argument --platform: invalid choice: '${platform}' (choose from ${[...allowed].join(', ')})`);
    return 2;
  }
  const cmd = rest[0];
  if (!cmd || cmd === '-h' || cmd === '--help') {
    console.log(usage());
    return cmd ? 0 : 2;
  }
  const args = rest.slice(1);
  const opt = (name: string): string | undefined => {
    const i = args.indexOf(name);
    if (i >= 0) return args[i + 1];
    const eq = args.find((a) => a.startsWith(name + '='));
    return eq ? eq.slice(name.length + 1) : undefined;
  };
  const flag = (name: string) => args.includes(name);
  const positional = args.filter((a, i) => !a.startsWith('-') && !(i > 0 && ['--content', '--out', '--zip', '--theme', '--date', '--niche'].includes(args[i - 1]!)));

  try {
    if (cmd === 'specs') {
      console.log(JSON.stringify(loadSpecs(), null, 2));
      return 0;
    }
    if (cmd === 'validate') {
      const p = positional[0];
      if (!p) {
        console.error('validate 需要目录');
        return 2;
      }
      const report = validateDir(path.resolve(p), platform);
      console.log(formatReport(report));
      return report.ok ? 0 : 1;
    }
    if (cmd === 'generate') {
      const content = opt('--content');
      const out = opt('--out');
      if (!content) {
        console.error('generate 需要 --content <内容.json>');
        return 2;
      }
      if (!out) {
        console.error('TS 版 interactive generate 必须显式 --out <目录>（不自动写 episodes/）。');
        return 2;
      }
      const data = loadContentFile(path.resolve(content));
      const single = flag('--single');
      const force = flag('--force');
      generate(data, path.resolve(out), platform, { singleFile: single });
      const report = validateDir(path.resolve(out), platform);
      console.log(`generated -> ${out}`);
      console.log(formatReport(report));
      const zip = opt('--zip');
      if (zip && !flag('--no-zip')) {
        const z = buildZip(path.resolve(out), path.resolve(zip), platform, { strict: !force });
        console.log(`zip -> ${z} (${fs.statSync(z).size} bytes)`);
      }
      return report.ok || force ? 0 : 1;
    }
    if (cmd === 'pack') {
      const p = positional[0];
      const zip = opt('--zip');
      if (!p || !zip) {
        console.error('pack 需要 <目录> 和 --zip <out.zip>');
        return 2;
      }
      const z = buildZip(path.resolve(p), path.resolve(zip), platform, { strict: !flag('--force') });
      console.log(`zip -> ${z} (${fs.statSync(z).size} bytes)`);
      console.log(formatReport(validateDir(path.resolve(p), platform)));
      return 0;
    }
    console.error(`未知子命令: interactive ${cmd}\n`);
    console.error(usage());
    return 2;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return err instanceof PackError ? 1 : 1;
  }
}

const self = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (self.toLowerCase() === invoked.toLowerCase()) {
  process.exitCode = interactiveCliMain(process.argv.slice(2));
}
