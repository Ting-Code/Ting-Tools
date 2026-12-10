/**
 * 跨平台热度：抓取 + 分析摘要；可选 --json / --html（9:16 episode）。
 *   npx tsx src/platform-trends/scripts/analyze-trends.ts
 *   npx tsx src/platform-trends/scripts/analyze-trends.ts --html --theme 今日热度 --out D:\tmp\ting-trends
 *   npx tsx src/platform-trends/scripts/analyze-trends.ts --from-json sample.json   # 离线样本，不抓外网
 */
import fs from 'node:fs';
import path from 'node:path';
import { analyze, type FetchResult, type HotItem } from '../analyze.js';
import { fetchBilibili } from '../fetch-bilibili.js';
import { fetchDouyin } from '../fetch-douyin.js';
import { fetchWeibo } from '../fetch-weibo.js';
import { renderTrendsHtml } from '../render-report.js';
import { cacheDir, episodeDir, findRepoRoot } from '../../shared/paths.js';

const PLATFORM_LABEL: Record<string, string> = {
  bilibili: 'B站',
  weibo: '微博',
  douyin: '抖音',
};

const FETCHERS: Record<string, () => Promise<HotItem[]>> = {
  bilibili: fetchBilibili,
  weibo: fetchWeibo,
  douyin: fetchDouyin,
};

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function nowAsOf(): string {
  const d = new Date();
  const date = todayIso();
  const hm = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Singapore',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${date} ${hm}`;
}

function fmtCount(value: unknown): string {
  if (value == null) return '-';
  const number = Number(value);
  if (!Number.isFinite(number)) return '-';
  if (Math.abs(number) >= 10000) return `${parseFloat((number / 10000).toFixed(2))}万`;
  if (Math.abs(number - Math.round(number)) < 1e-6) return String(Math.round(number));
  return number.toFixed(1);
}

function printSummary(report: ReturnType<typeof analyze>, asof: string, topN: number): void {
  console.log();
  console.log('=== 跨平台热度摘要', asof, '===');
  console.log(
    '成功',
    report.summary.ok_count,
    '家 · 失败',
    report.summary.fail_count,
    '家 · 条目',
    report.summary.total_items,
  );
  console.log('小红书/视频号未接入；热度不跨平台换算。');
  console.log();
  for (const result of report.results) {
    const label = PLATFORM_LABEL[result.platform] || result.platform;
    if (result.error) {
      console.log('#', label, 'FAIL:', result.error);
      console.log();
      continue;
    }
    const kind = result.platform === 'bilibili' ? '作品' : '话题/热词';
    console.log('#', label, '·', result.items.length, kind);
    for (const item of result.items.slice(0, topN)) {
      const rank = item.rank ?? '-';
      const bits = [String(rank), item.title];
      if (item.author) bits.push(item.author);
      if (item.niche && item.niche !== '未标注') bits.push(item.niche);
      if (item.heat != null) bits.push(fmtCount(item.heat));
      console.log(' ', bits.join(' · '));
    }
    console.log();
  }
  if (report.overlaps.length) {
    console.log('# 跨平台重合', report.overlaps.length, '组');
    for (const row of report.overlaps.slice(0, 8)) {
      const plats = (row.platforms as string[]).map((p) => PLATFORM_LABEL[p] || p).join('×');
      const titles = (row.platforms as string[]).map((p) => (row.titles as any)[p]).join(' / ');
      console.log(' -', plats + ':', titles);
    }
    console.log();
  }
  console.log('生成数据仅供参考，不构成任何决策依据。');
}

function writeCache(
  report: ReturnType<typeof analyze>,
  outDir: string,
  asof: string,
  platforms: string[],
): string {
  fs.mkdirSync(outDir, { recursive: true });
  for (const result of report.results) {
    const payload = { platform: result.platform, error: result.error ?? null, items: result.items };
    fs.writeFileSync(
      path.join(outDir, `${result.platform}.json`),
      JSON.stringify(payload, null, 2) + '\n',
      'utf-8',
    );
  }
  const analysis = {
    asof,
    platforms,
    bilibili_niches: report.bilibili_niches,
    weibo_niches: report.weibo_niches,
    overlaps: report.overlaps,
    summary: report.summary,
  };
  const p = path.join(outDir, 'analysis.json');
  fs.writeFileSync(p, JSON.stringify(analysis, null, 2) + '\n', 'utf-8');
  return p;
}

async function fetchAll(platforms: string[]): Promise<FetchResult[]> {
  const results: FetchResult[] = [];
  for (const name of platforms) {
    const fn = FETCHERS[name];
    console.log('[fetch]', name);
    try {
      const items = await fn!();
      console.log('  ok', items.length);
      results.push({ platform: name, items });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.log('  FAIL', msg);
      results.push({ platform: name, items: [], error: msg });
    }
  }
  return results;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    console.log(`用法: analyze-trends [--platform a,b] [--top N] [--json] [--html] [--theme T] [--date YYYY-MM-DD] [--niche trends] [--out 目录] [--from-json 样本.json]
默认打印摘要；--html 写 9:16 episode；--from-json 离线分析不抓外网。`);
    return 0;
  }
  const platforms = (argValue(args, '--platform') || 'bilibili,weibo,douyin')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const unknown = platforms.filter((p) => !FETCHERS[p]);
  if (unknown.length) {
    console.error('unknown platform: ' + unknown.join(','));
    return 2;
  }
  const topN = Math.max(1, Number(argValue(args, '--top') || '10'));
  const wantJson = args.includes('--json') || args.includes('--html');
  const wantHtml = args.includes('--html');
  const theme = (argValue(args, '--theme') || '今日热度').trim() || '今日热度';
  const day = argValue(args, '--date') || todayIso();
  const niche = (argValue(args, '--niche') || 'trends').trim() || 'trends';
  const outRoot = argValue(args, '--out');
  const fromJson = argValue(args, '--from-json');

  let results: FetchResult[];
  if (fromJson) {
    results = JSON.parse(fs.readFileSync(fromJson, 'utf-8'));
  } else {
    results = await fetchAll(platforms);
  }
  const report = analyze(results);
  const asof = nowAsOf();
  printSummary(report, asof, topN);

  const repo = findRepoRoot();
  if (wantJson && !wantHtml) {
    const dir = outRoot
      ? path.join(outRoot, `trends_${day}`)
      : cacheDir(`trends_${day}`, repo);
    const p = writeCache(report, dir, asof, platforms);
    console.log('[json]', p);
  }
  if (wantHtml) {
    const ep = outRoot
      ? path.join(outRoot, niche, `${day}_${theme}`)
      : episodeDir(niche, day, theme, repo);
    fs.mkdirSync(ep, { recursive: true });
    const cache = outRoot
      ? path.join(outRoot, 'cache', `${day}_${theme}`)
      : cacheDir(`${day}_${theme}`, repo);
    writeCache(report, cache, asof, platforms);
    const htmlPath = renderTrendsHtml({
      theme,
      asof,
      report,
      outPath: path.join(ep, 'index.html'),
    });
    const meta = {
      niche,
      theme,
      date: day,
      platforms,
      asof,
      generated_at: new Date().toISOString().slice(0, 19),
      html: 'index.html',
      format: '9:16-ppt-deck',
      data_tool: 'src/platform-trends',
      cache: path.relative(repo, cache).replace(/\\/g, '/'),
      summary: report.summary,
      source: 'typescript',
    };
    fs.writeFileSync(path.join(ep, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf-8');
    console.log('[html]', htmlPath);
  }
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
