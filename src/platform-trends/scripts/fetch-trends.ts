/**
 * 抓取跨平台热榜（TS）。写出 JSON 到 --out（冒烟用 D:\tmp）。
 *   npx tsx src/platform-trends/scripts/fetch-trends.ts --out D:\tmp\ting-trends-fetch
 */
import fs from 'node:fs';
import path from 'node:path';
import { fetchBilibili } from '../fetch-bilibili.js';
import { fetchWeibo } from '../fetch-weibo.js';
import { fetchDouyin } from '../fetch-douyin.js';
import type { HotItem } from '../types.js';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const out = argValue(args, '--out') || path.join('D:\\tmp', 'ting-trends-fetch');
  const platforms = (argValue(args, '--platforms') || 'bilibili,weibo,douyin').split(',').map((s) => s.trim());
  fs.mkdirSync(out, { recursive: true });
  const all: HotItem[] = [];
  const errors: Record<string, string> = {};
  if (platforms.includes('bilibili')) {
    try {
      const items = await fetchBilibili();
      all.push(...items);
      console.log(`bilibili=${items.length}`);
    } catch (e) {
      errors.bilibili = e instanceof Error ? e.message : String(e);
      console.error('bilibili fail', errors.bilibili);
    }
  }
  if (platforms.includes('weibo')) {
    try {
      const items = await fetchWeibo();
      all.push(...items);
      console.log(`weibo=${items.length}`);
    } catch (e) {
      errors.weibo = e instanceof Error ? e.message : String(e);
      console.error('weibo fail', errors.weibo);
    }
  }
  if (platforms.includes('douyin')) {
    try {
      const items = await fetchDouyin();
      all.push(...items);
      console.log(`douyin=${items.length}`);
    } catch (e) {
      errors.douyin = e instanceof Error ? e.message : String(e);
      console.error('douyin fail', errors.douyin);
    }
  }
  fs.writeFileSync(path.join(out, 'items.json'), JSON.stringify(all, null, 2) + '\n', 'utf-8');
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify({ count: all.length, errors, source: 'typescript' }, null, 2) + '\n', 'utf-8');
  console.log(`wrote ${out} count=${all.length}`);
  return Object.keys(errors).length === platforms.length ? 1 : 0;
}

main().then((c) => (process.exitCode = c));
