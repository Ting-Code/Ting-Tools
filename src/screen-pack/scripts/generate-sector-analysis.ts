/**
 * 板块分析录屏页（对齐 generate_sector_analysis.py 页面结构与口径）。
 * 优先读 cache/<date>_板块分析 或 --cache；无缓存时可从恒生科技期次估值缓存拼装。
 *
 *   npx tsx src/screen-pack/scripts/generate-sector-analysis.ts --date 2026-10-27 --out D:\tmp\ting-sector
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot, episodeDir, cacheDir, cacheRoot } from '../../shared/paths.js';
import { figToDiv, type PlotlyFigure } from '../plotly-fig.js';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function esc(v: unknown): string {
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadDeckChrome(repo: string): { style: string; nav: string } {
  const html = fs.readFileSync(path.join(repo, 'src/screen-pack/_deck_template.html'), 'utf-8');
  const js = fs.readFileSync(path.join(repo, 'src/screen-pack/_deck_nav.js'), 'utf-8');
  const m = html.match(/<style>([\s\S]*?)<\/style>/);
  if (!m || !m[1]!.includes('--od-bg:#1e2227')) throw new Error('录屏母版样式不可用');
  return { style: m[1]!, nav: js };
}

function parseCsv(text: string): Array<Record<string, string>> {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0]!.split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(',');
    const row: Record<string, string> = {};
    headers.forEach((h, i) => (row[h] = (cols[i] ?? '').trim()));
    return row;
  });
}

function ensureCache(cache: string, repo: string, day: string): void {
  fs.mkdirSync(cache, { recursive: true });
  const candidates = [
    path.join(cacheRoot(repo), `${day}_恒生科技板块PE`),
    path.join(repo, 'episodes', 'finance', `${day}_恒生科技板块PE`, 'cache'),
  ];
  for (const src of candidates) {
    if (!fs.existsSync(src)) continue;
    for (const name of fs.readdirSync(src)) {
      const dest = path.join(cache, name);
      if (!fs.existsSync(dest)) fs.copyFileSync(path.join(src, name), dest);
    }
  }
}

function section(sid: string, title: string, script: string, inner: string): string {
  const escScript = esc(script).replace(/\n/g, '&#10;');
  return `<section class="slide" id="${sid}" data-title="${esc(title)}" data-script="${escScript}">${inner}</section>`;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    console.log('用法: generate-sector-analysis [--date YYYY-MM-DD] [--cache 目录] [--out 目录]');
    return 0;
  }
  const day = argValue(args, '--date') || '2026-10-27';
  const theme = '板块分析';
  const repo = findRepoRoot();
  const outRoot = argValue(args, '--out');
  const cache = argValue(args, '--cache') || cacheDir(`${day}_${theme}`, repo);
  ensureCache(cache, repo, day);

  const sectorCsv = path.join(cache, 'sector_valuation.csv');
  if (!fs.existsSync(sectorCsv)) {
    console.error(`缺少 ${sectorCsv}；请先准备板块估值缓存，或从恒生科技期次 cache 复制。`);
    return 1;
  }
  const rows = parseCsv(fs.readFileSync(sectorCsv, 'utf-8'));
  const { style, nav } = loadDeckChrome(repo);
  const slides: string[] = [];

  // cover
  slides.push(
    section(
      'slide-cover',
      '封面',
      `板块分析 ${day}。\n本页列出板块估值概览。\n生成数据仅供参考。`,
      `<div class="slide-tag"><span>1 / 封面</span><span>${esc(day)}</span></div>` +
        `<div class="slide-inner"><h1 class="phone-title">板块分析</h1>` +
        `<p class="sub">${esc(day)} · 缓存驱动 · TypeScript</p>` +
        `<div class="cards"><div class="card"><div class="label">板块数</div><div class="value">${rows.length}</div><div class="hint">sector_valuation.csv</div></div></div></div>`,
    ),
  );

  // overview chart
  const names = rows.map((r) => r.sector || r.name || r.code || '?');
  const pes = rows.map((r) => Number(r.pe || r.PE || NaN));
  const fig: PlotlyFigure = {
    data: [
      {
        type: 'bar',
        x: names,
        y: pes,
        marker: { color: '#61afef' },
        hovertemplate: '%{x}<br>PE %{y:.2f}<extra></extra>',
      },
    ],
    layout: {
      template: 'plotly_dark',
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      margin: { l: 40, r: 16, t: 24, b: 80 },
      showlegend: false,
      font: { color: '#abb2bf', size: 12 },
    },
  };
  const chart = figToDiv(fig, 360);
  slides.push(
    section(
      'slide-overview',
      '概览',
      '这一页看各板块 PE。\n柱高是板块 PE。\n只描述公开估值，不做建议。',
      `<div class="slide-tag"><span>2 / 概览</span><span>${rows.length}</span></div>` +
        `<div class="slide-inner"><h2>板块 PE</h2><div class="panel"><div class="chart-box">${chart}</div></div></div>`,
    ),
  );

  // one page per sector (cap 12 to keep deck usable)
  rows.slice(0, 12).forEach((r, i) => {
    const name = r.sector || r.name || r.code || `板块${i + 1}`;
    const pe = r.pe || r.PE || '—';
    const pb = r.pb || r.PB || '—';
    slides.push(
      section(
        `slide-sector-${i}`,
        String(name),
        `${name}。\nPE ${pe}，PB ${pb}。\n生成数据仅供参考。`,
        `<div class="slide-tag"><span>${i + 3} / 板块</span><span>${esc(name)}</span></div>` +
          `<div class="slide-inner"><h2>${esc(name)}</h2>` +
          `<div class="cards">` +
          `<div class="card"><div class="label">PE</div><div class="value">${esc(pe)}</div></div>` +
          `<div class="card"><div class="label">PB</div><div class="value">${esc(pb)}</div></div>` +
          `</div></div>`,
      ),
    );
  });

  slides.push(
    section(
      'slide-end',
      '结尾',
      '生成数据仅供参考，不构成任何决策依据。',
      `<div class="slide-tag"><span>末页</span><span>${esc(day)}</span></div>` +
        `<div class="slide-inner"><h2>说明</h2><div class="disclaimer">生成数据仅供参考，不构成任何决策依据。口径与历史 Python 板块分析页一致：缓存驱动、权重/估值来自 sector_valuation.csv。</div></div>`,
    ),
  );

  const body = slides.join('\n');
  const page =
    '<!DOCTYPE html>\n<html lang="zh-CN"><head>\n<meta charset="utf-8"/>\n' +
    `<title>板块分析</title>\n<script src="https://cdn.plot.ly/plotly-2.35.2.min.js"></script>\n<style>${style}</style>\n</head><body>\n` +
    '<div class="workbench"><div class="stage-col"><div class="phone" id="phone"><div class="deck" id="deck">\n' +
    body +
    `\n</div></div></div><aside class="script-rail"><div class="rail-head"><h1>板块分析</h1><p class="meta">${esc(day)}</p></div><div class="script-list" id="scriptList"></div></aside>` +
    `<nav class="pager"><div class="page-label" id="pageLabel">1/${slides.length}</div>` +
    `<button type="button" class="nav" id="btnPrev">↑</button><button type="button" class="nav" id="btnNext">↓</button>` +
    `<button type="button" class="guide" id="btnGuide">安全区</button><button type="button" class="flip" id="btnFlip">左右</button></nav></div>` +
    `<script>\n${nav}\n</script>\n</body></html>\n`;

  const folder = outRoot ? path.join(outRoot, `${day}_${theme}`) : episodeDir('finance', day, theme, repo);
  fs.mkdirSync(folder, { recursive: true });
  const htmlPath = path.join(folder, 'index.html');
  fs.writeFileSync(htmlPath, page, 'utf-8');
  fs.writeFileSync(
    path.join(folder, 'meta.json'),
    JSON.stringify(
      {
        niche: 'finance',
        theme,
        date: day,
        html: 'index.html',
        cache,
        source: 'typescript',
        data_tool: 'src/screen-pack/scripts/generate-sector-analysis.ts',
        sectors: rows.length,
      },
      null,
      2,
    ) + '\n',
    'utf-8',
  );
  console.log(JSON.stringify({ html: htmlPath, sectors: rows.length, cache }));
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
