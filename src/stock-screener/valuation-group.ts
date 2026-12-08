/** 多股估值总览：每只生成单股页 + 总览表/导航（iframe）。完整单页多图 canvas 总览仍可用 Python。 */
import fs from 'node:fs';
import path from 'node:path';
import type { ValuationPoint } from './analysis.js';
import { writeValuationPage, type ValuationSummary } from './valuation-page.js';

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(v: unknown, nd = 2, suffix = ''): string {
  if (v == null) return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(nd) + suffix;
}

export interface GroupItem {
  name: string;
  code: string;
  series: ValuationPoint[];
  summary: ValuationSummary;
  weight?: number | null;
  note?: string | null;
}

export function writeValuationGroupPage(
  title: string,
  items: GroupItem[],
  outDir: string,
  opts: { heading?: string; lead?: string } = {},
): string {
  fs.mkdirSync(outDir, { recursive: true });
  const asofs = items.map((i) => String(i.summary.asof || '')).filter(Boolean);
  const asof = asofs.sort().at(-1) || '—';
  const heading = opts.heading || title;
  const hasWeight = items.some((i) => i.weight != null);
  const weightTh = hasWeight ? '<th>占净值</th>' : '';
  const lead =
    opts.lead ||
    `截至 ${esc(asof)}。下表与导航对应各股官方 PE/PB 快照；点开可看单股图。生成数据仅供参考，不构成投资建议。`;

  const rowsHtml: string[] = [];
  const navHtml: string[] = [];
  const sections: string[] = [];

  items.forEach((item, idx) => {
    const code = item.code;
    const sub = path.join(outDir, code);
    writeValuationPage(item.name, code, item.series, item.summary, sub);
    const sid = `stock-${esc(code)}`;
    const i = idx + 1;
    const w = item.weight != null ? `<td class="num">${Number(item.weight).toFixed(2)}%</td>` : '';
    rowsHtml.push(
      `<tr><td>${i}</td><td><a href="#${sid}">${esc(item.name)}</a></td><td>${esc(code)}</td>${w}` +
        `<td class="num">${esc(fmt(item.summary.price))}</td>` +
        `<td class="num">${esc(fmt(item.summary.pe))}</td>` +
        `<td class="num">${esc(fmt(item.summary.pe_percentile, 1, '%'))}</td>` +
        `<td class="num">${esc(fmt(item.summary.pb))}</td>` +
        `<td class="num">${esc(fmt(item.summary.pb_percentile, 1, '%'))}</td>` +
        `<td>${esc(item.summary.report_date || '—')}</td></tr>`,
    );
    navHtml.push(
      `<a href="#${sid}"><span class="nav-name">${esc(item.name)}</span>` +
        `<span class="nav-meta">${esc(code)}　PE ${esc(fmt(item.summary.pe))}</span></a>`,
    );
    const note = item.note ? `<p class="note">${esc(item.note)}</p>` : '';
    sections.push(
      `<section class="stock" id="${sid}"><h2>${i}. ${esc(item.name)} ${esc(code)}</h2>${note}` +
        `<p><a href="./${esc(code)}/index.html">打开单股估值页</a></p>` +
        `<iframe src="./${esc(code)}/index.html" style="width:100%;height:720px;border:1px solid #e3e3e3;background:#fff" loading="lazy"></iframe></section>`,
    );
  });

  const page =
    `<!DOCTYPE html>\n<html lang="zh-CN"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(heading)}</title>` +
    `<style>body{margin:0;background:#f3f4f6;color:#1a1a1a;font-family:"Microsoft YaHei","PingFang SC",sans-serif}` +
    `main{max-width:1080px;margin:0 auto;padding:32px 220px 56px 20px}h1{font-size:26px;margin:0 0 8px}h2{font-size:20px;margin:0 0 8px}` +
    `.lead,.note{color:#4b4b4b;font-size:14px;line-height:1.7}.note{color:#7a3b00}` +
    `.summary,.stock{background:#fff;border:1px solid #e3e3e3;margin-top:18px;padding:16px;scroll-margin-top:16px}` +
    `table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:8px 10px;border-bottom:1px solid #eee;text-align:left;white-space:nowrap}` +
    `td.num{text-align:right;font-variant-numeric:tabular-nums}a{color:#1d4e89;text-decoration:none}` +
    `nav.toc{position:fixed;top:24px;right:16px;width:190px;max-height:calc(100vh - 48px);overflow:auto;background:#fff;border:1px solid #e3e3e3;padding:10px 0}` +
    `nav.toc a{display:block;padding:7px 12px;color:#1a1a1a}.nav-name{display:block;font-size:13px}.nav-meta{display:block;color:#666;font-size:11px;margin-top:2px}` +
    `footer{margin-top:16px;color:#666;font-size:12px;line-height:1.7}</style></head><body>` +
    `<nav class="toc">${navHtml.join('')}</nav><main>` +
    `<h1>${esc(heading)}</h1><p class="lead">${lead}</p>` +
    `<div class="summary"><table><thead><tr><th>#</th><th>名称</th><th>代码</th>${weightTh}<th>股价</th><th>PE</th><th>PE分位</th><th>PB</th><th>PB分位</th><th>报告期</th></tr></thead>` +
    `<tbody>${rowsHtml.join('')}</tbody></table></div>` +
    sections.join('') +
    `<footer>单季盈利≤0 时 PE 留空。生成数据仅供参考，不构成投资建议。</footer></main></body></html>`;

  const indexPath = path.join(outDir, 'index.html');
  fs.writeFileSync(indexPath, page, 'utf-8');
  fs.writeFileSync(
    path.join(outDir, 'summary.json'),
    JSON.stringify(
      {
        title: heading,
        asof,
        items: items.map((it) => ({
          name: it.name,
          code: it.code,
          weight: it.weight ?? null,
          pe: it.summary.pe ?? null,
          pb: it.summary.pb ?? null,
          pe_percentile: it.summary.pe_percentile ?? null,
          pb_percentile: it.summary.pb_percentile ?? null,
          asof: it.summary.asof ?? null,
        })),
      },
      null,
      2,
    ) + '\n',
    'utf-8',
  );
  return indexPath;
}
