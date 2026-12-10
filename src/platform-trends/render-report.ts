/**
 * platform-trends 9:16 deck HTML（对齐 tools/platform-trends/src/render_report.py）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TrendReport } from './analyze.js';
import { buildSlides, esc } from './render-slides.js';

const PLOTLY_CDN = 'https://cdn.plot.ly/plotly-2.35.2.min.js';

function loadChrome(): { style: string; nav: string } {
  const base = path.dirname(fileURLToPath(import.meta.url));
  // deck 模板在 screen-pack
  const screen = path.join(base, '..', 'screen-pack');
  const htmlPath = path.join(screen, '_deck_template.html');
  const jsPath = path.join(screen, '_deck_nav.js');
  if (!fs.existsSync(htmlPath) || !fs.existsSync(jsPath)) {
    throw new Error('找不到 screen-pack 录屏母版');
  }
  const template = fs.readFileSync(htmlPath, 'utf-8');
  const match = template.match(/<style>([\s\S]*?)<\/style>/);
  if (!match || !match[1]!.includes('--od-bg:#1e2227')) {
    throw new Error('录屏母版样式不可用');
  }
  return { style: match[1]!, nav: fs.readFileSync(jsPath, 'utf-8') };
}

export function renderTrendsHtml(opts: {
  theme: string;
  asof: string;
  report: TrendReport;
  outPath: string;
}): string {
  const slides = buildSlides(opts.theme, opts.asof, opts.report);
  const { style, nav } = loadChrome();
  const body = slides.join('\n');
  const meta = `抓取 ${opts.asof} · 左录屏 / 中文案 / 右翻页 · L 左右对调`;
  const extraCss =
    '.rank-list{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px;max-height:100%;overflow:auto}' +
    '.rank-list li{display:flex;gap:8px;align-items:flex-start;background:var(--od-panel-2);border:1px solid var(--od-line);border-radius:8px;padding:8px 10px}' +
    '.rank-list .n{color:var(--od-cyan);font-variant-numeric:tabular-nums;min-width:1.6em}' +
    '.rank-list .t{flex:1;color:#e6e6e6;font-size:1.05rem;line-height:1.35}' +
    '.rank-list .m{color:var(--od-muted);font-size:.9rem;white-space:nowrap}';
  const page =
    '<!DOCTYPE html>\n' +
    '<html lang="zh-CN"><head>\n' +
    '<meta charset="utf-8"/>\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>\n' +
    `<title>${esc(opts.theme)}</title>\n` +
    `<script src="${PLOTLY_CDN}"></script>\n` +
    `<style>${style}\n${extraCss}</style>\n` +
    '</head><body>\n' +
    '<div class="workbench">\n' +
    '  <div class="stage-col">\n' +
    '    <div class="phone" id="phone">\n' +
    '      <div class="safe-guides" id="safeGuides" aria-hidden="true">\n' +
    '        <div class="band band-top"></div>\n' +
    '        <div class="band band-bottom"></div>\n' +
    '        <div class="band band-left"></div>\n' +
    '        <div class="band band-right"></div>\n' +
    '        <div class="label top">顶栏 · 状态/频道</div>\n' +
    '        <div class="label bottom">底栏遮挡带</div>\n' +
    '        <div class="label right">右缘</div>\n' +
    '      </div>\n' +
    '      <div class="deck" id="deck">\n' +
    body +
    '\n      </div>\n' +
    '    </div>\n' +
    '  </div>\n' +
    '  <aside class="script-rail" aria-label="script">\n' +
    '    <div class="rail-head">\n' +
    '      <p class="eyebrow">Script</p>\n' +
    `      <h1>${esc(opts.theme)}</h1>\n` +
    `      <p class="meta">${esc(meta)}</p>\n` +
    '    </div>\n' +
    '    <div class="script-list" id="scriptList"></div>\n' +
    '  </aside>\n' +
    '  <nav class="pager" aria-label="pager">\n' +
    `    <div class="page-label" id="pageLabel">1/${slides.length}</div>\n` +
    '    <button type="button" class="nav" id="btnPrev" title="prev">↑</button>\n' +
    '    <button type="button" class="nav" id="btnNext" title="next">↓</button>\n' +
    '    <button type="button" class="guide" id="btnGuide" title="safe">安全区</button>\n' +
    '    <button type="button" class="flip" id="btnFlip" title="swap layout">左右</button>\n' +
    '  </nav>\n' +
    '</div>\n' +
    `<script>\n${nav}\n</script>\n` +
    '</body></html>\n';
  fs.mkdirSync(path.dirname(opts.outPath), { recursive: true });
  fs.writeFileSync(opts.outPath, page, 'utf-8');
  return opts.outPath;
}
