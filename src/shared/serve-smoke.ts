/** 一次性冒烟：起服务、拉 index.html、关掉。不长期占用端口。 */
import http from 'node:http';
import { startStaticServer } from './http-serve.js';

async function fetchText(url: string): Promise<{ status: number; len: number }> {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode || 0, len: Buffer.concat(chunks).length }));
    }).on('error', reject);
  });
}

async function main(): Promise<number> {
  const dir = process.argv[2];
  const port = Number(process.argv[3] || 8799);
  if (!dir) {
    console.error('用法: serve-smoke <目录> [port]');
    return 2;
  }
  const server = startStaticServer(dir, port, { open: false });
  await new Promise((r) => setTimeout(r, 200));
  try {
    const r = await fetchText(`http://127.0.0.1:${port}/index.html`);
    console.log(`OK http=${r.status} len=${r.len} port=${port}`);
    return r.status === 200 && r.len > 0 ? 0 : 1;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

main().then((c) => (process.exitCode = c), (e) => { console.error(e); process.exitCode = 1; });
