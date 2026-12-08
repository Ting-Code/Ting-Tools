/**
 * 头部 ETF 9:16 录屏页（TS）。对齐 generate_etf_episode.py。
 * 份额/规模：离线 buildEtfMarketShareOffline；板块估值：只读 etf_board_valuation_* 缓存。
 * 必须 --out；默认不写 episodes。
 *
 *   npx tsx src/screen-pack/scripts/generate-etf-html.ts --out D:\tmp\ting-screen-etf
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepoRoot } from '../../shared/paths.js';
import { buildEtfMarketShareOffline } from '../../stock-screener/etf-share-offline.js';
import type { EtfGroup } from '../../stock-screener/etf-page.js';
import { buildBoardValuationsFromCache } from '../etf-board-valuation.js';

const NOTE =
  '前九页为头部 ETF 规模/份额/异动；后三页为对应板块估值（点位用官方指数，' +
  'PE/PB 用乐咕滚动加权；科创 PE/PB 为科创板整体，创业板 PE/PB 为创业板50）。生成数据仅供参考。';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function esc(text: string, quote = false): string {
  let s = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (quote) s = s.replace(/"/g, '&quot;');
  return s;
}

function packDir(): string {
  return path.dirname(fileURLToPath(import.meta.url)); // scripts/
}

function screenPackDir(): string {
  return path.dirname(packDir());
}

function loadDeckTemplate(): string {
  const base = screenPackDir();
  const html = fs.readFileSync(path.join(base, '_deck_template.html'), 'utf8');
  const js = fs.readFileSync(path.join(base, '_deck_nav.js'), 'utf8');
  const marker = '</body>';
  if (!html.includes(marker)) throw new Error('deck template missing </body>');
  return html.replace(marker, `<script>\n${js}\n</script>${marker}`);
}

function loadScreenJs(): { draw: string; val: string; mount: string } {
  const base = screenPackDir();
  return {
    draw: fs.readFileSync(path.join(base, '_etf_draw_screen.js'), 'utf8'),
    val: fs.readFileSync(path.join(base, '_etf_val.js'), 'utf8'),
    mount: fs.readFileSync(path.join(base, '_etf_mount.js'), 'utf8'),
  };
}

interface WeeklyPoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  share: number | null;
  lots: number;
}

function weeklyPoints(group: EtfGroup): WeeklyPoint[] {
  return group.weekly.map((row) => ({
    date: row.date.slice(0, 10),
    open: Math.round(row.open * 100) / 100,
    high: Math.round(row.high * 100) / 100,
    low: Math.round(row.low * 100) / 100,
    close: Math.round(row.close * 100) / 100,
    share: row.share_pct == null || !Number.isFinite(row.share_pct) ? null : Math.round(row.share_pct * 1000) / 1000,
    lots: Math.round((row.shares / 1e8) * 100) / 100,
  }));
}

function headsCaption(group: EtfGroup, asof: string): string {
  const names = group.members.map((m) => `${m.name} ${m.code}`).join('、');
  return `最新一周（截至 ${asof}）${group.members.length} 只：${names}`;
}

function headsScriptLine(group: EtfGroup): string {
  const names = group.members.map((m) => `${m.name} ${m.code}`).join('、');
  return `最新一周入选的是${names}。`;
}

interface Slide {
  title: string;
  tag: string;
  heads?: string;
  script: string;
}

function buildPages(groups: EtfGroup[]): { slides: Slide[]; charts: Record<string, unknown>[] } {
  const slides: Slide[] = [];
  const charts: Record<string, unknown>[] = [];
  const asof = String(groups[0]!.asof).slice(0, 10);
  for (const group of groups) {
    const label = group.label;
    const indexName = group.index_name;
    const market = group.market_name;
    const flow = group.flow.text;
    const points = weeklyPoints(group);
    const heads = headsCaption(group, asof);
    const spoken = headsScriptLine(group);

    slides.push({
      title: `${label}持有规模`,
      tag: `占${market}总市值`,
      heads,
      script:
        `这一页是${label}头部 ETF 的持有规模。\n` +
        `蓝线是基金份额乘收盘价，除以${market}总市值。头部按当周规模重选。\n` +
        `总市值大约从 2022 年起才有，所以这张图从那时候画。\n` +
        `${spoken}\n` +
        `只描述位置，不给操作建议。数据仅供参考。`,
    });
    charts.push({
      kind: 'ratio',
      index: indexName,
      rightName: `占${market}总市值`,
      rightKey: 'share',
      rightKind: 'pct',
      points: points.filter((r) => r.share != null),
    });

    slides.push({
      title: `${label}基金份额`,
      tag: '当周头部合计',
      heads,
      script: `这一页只看${label}的基金份额。\n${flow}\n${spoken}\n份额上升是申购，下降是赎回，不含价格涨跌。数据仅供参考。`,
    });
    charts.push({
      kind: 'lots',
      index: indexName,
      rightName: '份额（亿份）',
      rightKey: 'lots',
      rightKind: 'lots',
      points,
    });

    const rule = group.anomaly_rule;
    slides.push({
      title: `${label}申购异动`,
      tag: '周净申购',
      heads,
      script:
        `这一页看${label}头部的周净申购。\n` +
        `深红是指数下跌时多只一起大额申购，橙色是上涨时仍多只同步，绿色是大额赎回。\n` +
        `${spoken}\n` +
        `份额看不出账户，不能据此认定是某一家机构。数据仅供参考。`,
    });
    charts.push({
      kind: 'flow',
      index: indexName,
      rightName: '',
      rightKey: 'total',
      rightKind: 'lots',
      points: group.anomaly,
      rule: {
        total: Number(rule.total),
        sync: Number(rule.sync),
        each: Number(rule.each),
      },
    });
  }
  return { slides, charts };
}

function slideHtml(index: number, title: string, script: string, chartI: number, heads = ''): string {
  const scriptAttr = esc(script, true).replace(/\n/g, '&#10;');
  const box = `<div class="chart-box with-range" data-i="${chartI}"><canvas class="plot"></canvas><canvas class="range"></canvas></div>`;
  const headsHtml = heads ? `<p class="heads">${esc(heads)}</p>` : '';
  return (
    `<section class="slide slide-chart" id="slide-${index}" data-page="${index}" data-title="${esc(title, true)}" data-script="${scriptAttr}">` +
    `<div class="slide-inner"><h2>${esc(title)}</h2>${headsHtml}<div class="panel">${box}</div></div></section>`
  );
}

function renderEpisode(
  slides: Slide[],
  charts: Record<string, unknown>[],
  asof: string,
  out: string,
  note: string,
  dateLabel: string,
): string {
  const body = slides
    .map((page, i) => slideHtml(i + 1, page.title, page.script, i, page.heads || ''))
    .join('\n');
  let template = loadDeckTemplate();
  const startMark = '<div class="deck" id="deck">';
  const start = template.indexOf(startMark);
  const endMarkerAt = template.indexOf('id="slide-end"');
  const end = template.indexOf('      </div>', endMarkerAt);
  if (start < 0 || end < 0) throw new Error('deck template markers missing');
  let htmlText =
    template.slice(0, start + startMark.length) + '\n' + body + '\n' + template.slice(end);
  htmlText = htmlText
    .replace(/__NAME__/g, '头部ETF')
    .replace(/__CODE__/g, '十二张图')
    .replace(/__ASOF__/g, asof);
  htmlText = htmlText.replace(
    '</head>',
    '<style>.slide-chart .heads{flex:0 0 auto;margin:0;padding:0 8px 2px;text-align:center;' +
      'width:100%;font-size:.62rem;line-height:1.35;color:#444;font-weight:400;}</style>\n</head>',
  );
  htmlText = htmlText.replace('<script src="https://cdn.plot.ly/plotly-2.35.2.min.js"></script>', '');
  const data = JSON.stringify(charts).replace(/</g, '\\u003c');
  const js = loadScreenJs();
  const extra =
    '<script>\n' +
    js.draw +
    '\n' +
    js.val +
    '\n' +
    js.mount.replace('__CHARTS__', data) +
    '\n</script>\n';
  htmlText = htmlText.replace('</body>', extra + '</body>');
  fs.mkdirSync(out, { recursive: true });
  const pagePath = path.join(out, 'index.html');
  fs.writeFileSync(pagePath, htmlText, 'utf8');
  const meta = {
    theme: '头部ETF持有规模',
    date: dateLabel,
    asof,
    cache: `cache/etf_market_share_${asof}`,
    pages: slides.map((p) => p.title),
    note,
    source: 'typescript-screen-pack',
    format: '9:16-ppt-deck',
  };
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
  return pagePath;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    console.log('用法: generate-etf-html --out <目录> [--date YYYY-MM-DD]');
    console.log('离线：etf_holdings_src weeks/szse + 通达信 + cache/etf_board_valuation_*');
    console.log('必须 --out；默认不写 episodes。外网补份额 / 乐咕刷新仍用 Python。');
    return 0;
  }
  const out = argValue(args, '--out');
  const dateArg = argValue(args, '--date') || todayIso();
  if (!out) {
    console.error('需要 --out <目录>（建议 D:\\\\tmp\\\\...）');
    return 2;
  }
  const repoRoot = findRepoRoot();
  console.log('[1/3] offline etf market share');
  const groups = await buildEtfMarketShareOffline(repoRoot);
  const asof = String(groups[0]!.asof).slice(0, 10);
  console.log('  asof', asof, 'groups', groups.map((g) => `${g.id}:${g.members.length}`).join(' '));

  console.log('[2/3] pages + board valuations (cache)');
  const { slides, charts } = buildPages(groups);
  const vals = buildBoardValuationsFromCache(asof, repoRoot);
  for (const page of vals) {
    slides.push({ title: page.title, tag: page.tag, script: page.script });
    charts.push(page.chart);
  }
  console.log('  slides', slides.length, 'charts', charts.length);

  const root = path.resolve(out);
  // Python episode folder is date_theme; for --out we write directly into out (or out/date_theme)
  const folder = path.join(root, `${dateArg}_头部ETF持有规模`);
  console.log('[3/3] render ->', folder);
  const pagePath = renderEpisode(slides, charts, asof, folder, NOTE, dateArg);
  console.log('DONE', pagePath);
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
