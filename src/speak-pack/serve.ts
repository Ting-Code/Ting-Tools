/**
 * speak serve（TS）
 *   npx tsx src/speak-pack/cli.ts serve [目录] [--port 8777] [--no-open]
 */
import path from 'node:path';
import { startStaticServer } from '../shared/http-serve.js';

export function speakServeMain(argv: string[]): number {
  const args = argv[0] === 'serve' ? argv.slice(1) : argv;
  if (args.includes('-h') || args.includes('--help')) {
    console.log('用法: speak serve [目录] [--port 8777] [--no-open]');
    return 0;
  }
  let dir = process.cwd();
  let port = 8777;
  let open = true;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--port') port = Number(args[++i]);
    else if (a === '--no-open') open = false;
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
    return 0;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}
