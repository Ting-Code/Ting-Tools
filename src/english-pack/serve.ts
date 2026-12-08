/**
 * english serve（TS）
 *   npx tsx src/english-pack/cli.ts serve [目录] [--port 8781] [--open]
 */
import path from 'node:path';
import { findRepoRoot } from '../shared/paths.js';
import { startStaticServer } from '../shared/http-serve.js';

export function englishServeMain(argv: string[]): number {
  const args = argv[0] === 'serve' ? argv.slice(1) : argv;
  if (args.includes('-h') || args.includes('--help')) {
    console.log('用法: english serve [目录] [--port 8781] [--open]');
    return 0;
  }
  const repo = findRepoRoot();
  let dir = path.join(repo, 'tools', 'english-pack', 'practice', 'frontend-workplace');
  let port = 8781;
  let open = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--port') port = Number(args[++i]);
    else if (a === '--open') open = true;
    else if (!a.startsWith('-')) dir = path.resolve(a);
  }
  try {
    const server = startStaticServer(dir, port, { open });
    const stop = () => {
      server.close();
      console.log('\nstopped');
      process.exit(0);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    return 0; // keep alive via event loop
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}
