/** 本地 127.0.0.1 静态预览（对齐 english/speak 的 Python serve）。 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { exec } from 'node:child_process';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
};

export function resolveServeDir(dir: string): string {
  let folder = path.resolve(dir);
  if (fs.existsSync(folder) && fs.statSync(folder).isFile()) folder = path.dirname(folder);
  const index = path.join(folder, 'index.html');
  if (!fs.existsSync(index) || !fs.statSync(index).isFile()) {
    throw new Error(`这里没有 index.html：${folder}`);
  }
  return folder;
}

export function startStaticServer(
  folder: string,
  port: number,
  opts: { open?: boolean } = {},
): http.Server {
  const root = resolveServeDir(folder);
  const server = http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0] || '/');
      let rel = urlPath === '/' ? '/index.html' : urlPath;
      const file = path.normalize(path.join(root, rel));
      if (!file.startsWith(root)) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
      const addr = req.socket.remoteAddress || '';
      process.stderr.write(`${addr} - "${req.method} ${req.url}"\n`);
    } catch (err) {
      res.writeHead(500);
      res.end(String(err));
    }
  });
  server.listen(port, '127.0.0.1');
  const url = `http://127.0.0.1:${port}/index.html`;
  console.log(url);
  if (opts.open) {
    const cmd =
      process.platform === 'win32'
        ? `start "" "${url}"`
        : process.platform === 'darwin'
          ? `open "${url}"`
          : `xdg-open "${url}"`;
    exec(cmd);
  }
  return server;
}
