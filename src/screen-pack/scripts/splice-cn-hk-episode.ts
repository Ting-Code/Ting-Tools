/**
 * 把 A/港成分股估值页拼进官方 ETF 期（对齐 _splice_cn_hk_episode.py）。
 *
 *   npx tsx src/screen-pack/scripts/splice-cn-hk-episode.ts --episode episodes/finance/2026-11-26_头部ETF持有规模 -- konstituents D:\tmp\val-group --out D:\tmp\ting-splice
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '../../shared/paths.js';

const A_PE_LABEL = 'PE（上一季单季扣非年化）';
const A_PB_LABEL = 'PB（上一季净资产）';
const HK_PE_LABEL = 'PE（上一季单季归母年化）';
const HK_PB_LABEL = 'PB（上一季归母净资产）';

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

function fmtWeight(weight: number, userGiven = false): string {
  if (userGiven) {
    if (Math.abs(weight - Math.round(weight)) < 1e-9) return `${Math.round(weight)}%·用户给定`;
    return `${String(weight)}%·用户给定`;
  }
  return `${weight.toFixed(2)}%`;
}

function title(prefix: string, name: string, weight: number, userGiven = false): string {
  return `${prefix} ${name.replace(/[－—]/g, '-')}(${fmtWeight(weight, userGiven)}) 估值`;
}

interface Constituent {
  code: string;
  name: string;
  market: 'a' | 'hk';
  weight: number;
  user_given?: boolean;
  html?: string;
  pe?: number | null;
  pb?: number | null;
}

function loadConstituents(dir: string): Constituent[] {
  const metaPath = path.join(dir, 'meta.json');
  const listPath = path.join(dir, 'constituents.json');
  if (fs.existsSync(listPath)) {
    return JSON.parse(fs.readFileSync(listPath, 'utf-8'));
  }
  // fallback: scan child html / iframe pages from valuation-group
  const out: Constituent[] = [];
  if (fs.existsSync(metaPath)) {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    const items = meta.items || meta.stocks || [];
    for (const it of items) {
      out.push({
        code: String(it.code),
        name: String(it.name || it.code),
        market: String(it.market || '').toLowerCase().includes('hk') ? 'hk' : 'a',
        weight: Number(it.weight || 0),
        user_given: Boolean(it.user_given),
        html: it.html || it.page,
        pe: it.pe ?? it.summary?.pe ?? null,
        pb: it.pb ?? it.summary?.pb ?? null,
      });
    }
  }
  return out;
}

function extractSections(html: string): string[] {
  const sections: string[] = [];
  const re = /<section\b[\s\S]*?<\/section>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) sections.push(m[0]);
  return sections;
}

function buildConstituentSlide(c: Constituent): string {
  const peLabel = c.market === 'hk' ? HK_PE_LABEL : A_PE_LABEL;
  const pbLabel = c.market === 'hk' ? HK_PB_LABEL : A_PB_LABEL;
  const prefix = c.market === 'hk' ? '港股' : 'A股';
  const t = title(prefix, c.name, c.weight, Boolean(c.user_given));
  const pe = c.pe == null ? '—' : Number(c.pe).toFixed(2);
  const pb = c.pb == null ? '—' : Number(c.pb).toFixed(2);
  const script = `${t}。\n${peLabel} ${pe}。\n${pbLabel} ${pb}。\n生成数据仅供参考。`;
  const inner =
    `<div class="slide-tag"><span>${esc(prefix)}</span><span>${esc(c.code)}</span></div>` +
    `<div class="slide-inner"><h2>${esc(t)}</h2>` +
    `<div class="cards">` +
    `<div class="card"><div class="label">${esc(peLabel)}</div><div class="value">${esc(pe)}</div></div>` +
    `<div class="card"><div class="label">${esc(pbLabel)}</div><div class="value">${esc(pb)}</div></div>` +
    `</div>` +
    (c.html
      ? `<p class="sub">明细页：${esc(path.basename(c.html))}</p>`
      : '') +
    `</div>`;
  const escScript = esc(script).replace(/\n/g, '&#10;');
  return `<section class="slide" id="slide-const-${esc(c.code)}" data-title="${esc(t)}" data-script="${escScript}">${inner}</section>`;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    console.log(
      '用法: splice-cn-hk-episode --episode <ETF期目录> --constituents <估值总览或constituents.json目录> [--out 目录]',
    );
    return 0;
  }
  const repo = findRepoRoot();
  const episode = argValue(args, '--episode');
  const constituentsDir = argValue(args, '--constituents');
  const outDir = argValue(args, '--out');
  if (!episode || !constituentsDir) {
    console.error('需要 --episode 与 --constituents');
    return 2;
  }
  const epPath = path.isAbsolute(episode) ? episode : path.join(repo, episode);
  const indexPath = path.join(epPath, 'index.html');
  if (!fs.existsSync(indexPath)) {
    console.error('找不到 ETF 期 index.html: ' + indexPath);
    return 1;
  }
  const constituents = loadConstituents(constituentsDir);
  if (!constituents.length) {
    console.error('constituents 为空；请提供 constituents.json 或 valuation-group meta.json');
    return 1;
  }
  let html = fs.readFileSync(indexPath, 'utf-8');
  const extras = constituents.map(buildConstituentSlide).join('\n');
  if (!html.includes('id="deck"')) {
    console.error('ETF index.html 缺少 #deck');
    return 1;
  }
  // insert before </div> that closes #deck — append before last </div></div> of deck by marker
  if (html.includes('<!-- CN_HK_CONSTITUENTS -->')) {
    html = html.replace(/<!-- CN_HK_CONSTITUENTS -->[\s\S]*?<!-- \/CN_HK_CONSTITUENTS -->/, '');
  }
  const marker = '</div>\n    </div>\n  </div>\n  <aside class="script-rail"';
  const block = `\n<!-- CN_HK_CONSTITUENTS -->\n${extras}\n<!-- /CN_HK_CONSTITUENTS -->\n`;
  if (html.includes(marker)) {
    html = html.replace(marker, block + marker);
  } else {
    // fallback: before first closing of deck
    html = html.replace('</div>\n    </div>\n  </div>', block + '</div>\n    </div>\n  </div>');
  }

  const destDir = outDir || epPath;
  fs.mkdirSync(destDir, { recursive: true });
  const outHtml = path.join(destDir, 'index.html');
  fs.writeFileSync(outHtml, html, 'utf-8');
  fs.writeFileSync(
    path.join(destDir, 'splice-meta.json'),
    JSON.stringify(
      {
        episode: epPath,
        constituents: constituents.length,
        labels: { A_PE_LABEL, A_PB_LABEL, HK_PE_LABEL, HK_PB_LABEL },
        source: 'typescript',
      },
      null,
      2,
    ) + '\n',
    'utf-8',
  );
  console.log(JSON.stringify({ out: outHtml, spliced: constituents.length }));
  return 0;
}

main().then(
  (c) => (process.exitCode = c),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
