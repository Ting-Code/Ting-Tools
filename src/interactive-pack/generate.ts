/** 生成离线互动 HTML 包（对齐 tools/interactive-pack/src/generate.py）。 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '../shared/paths.js';
import { getSpec } from './specs.js';

type Obj = Record<string, unknown>;

/**
 * 对齐 Python json.dumps(obj, ensure_ascii=False)（不带 indent）：
 * 分隔符是 ", " 和 ": "；非 ASCII 原样；转义与 JSON 一致。
 */
export function pyJsonDumpsCompact(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (Number.isInteger(value)) return String(value);
    return String(value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(pyJsonDumpsCompact).join(', ') + ']';
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    return '{' + entries.map(([k, v]) => JSON.stringify(k) + ': ' + pyJsonDumpsCompact(v)).join(', ') + '}';
  }
  return JSON.stringify(value);
}

function escapeHtml(s: unknown): string {
  return String(s)
    .split('&').join('&amp;')
    .split('<').join('&lt;')
    .split('>').join('&gt;')
    .split('"').join('&quot;');
}

function replaceLiteral(html: string, token: string, value: string): string {
  return html.split(token).join(value);
}

/** Python str(x)：None -> "None"，bool -> "True"/"False"。 */
function pyStr(v: unknown): string {
  if (v === null || v === undefined) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  return String(v);
}

function truthy(v: unknown): boolean {
  if (v === null || v === undefined || v === false || v === '' || v === 0) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v as object).length > 0;
  return true;
}

function orDefault(v: unknown, d: string): unknown {
  return truthy(v) ? v : d;
}

export function localTodayIso(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function normalizePayload(data: Obj): Obj {
  const title = pyStr(orDefault(data.title, '互动页')).trim();
  const subtitle = pyStr(orDefault(data.subtitle, '')).trim();
  const brand = pyStr(orDefault(data.brand, 'Ting Media')).trim();
  let sections: unknown = truthy(data.sections) ? data.sections : [];
  if (!Array.isArray(sections)) throw new Error('sections must be a list');
  const normSections: Obj[] = [];
  (sections as unknown[]).forEach((sec, i) => {
    if (!sec || typeof sec !== 'object' || Array.isArray(sec)) throw new Error(`sections[${i}] must be object`);
    const s = sec as Obj;
    let items: unknown = truthy(s.items) ? s.items : [];
    if (Array.isArray(items) && items.length && typeof items[0] === 'string') {
      items = (items as unknown[]).map((t) => ({ text: t }));
    }
    const itemList = Array.isArray(items) ? (items as unknown[]) : [];
    normSections.push({
      heading: pyStr(orDefault(s.heading, `板块 ${i + 1}`)),
      body: pyStr(orDefault(s.body, '')),
      items: itemList
        .filter((it) => it && typeof it === 'object' && !Array.isArray(it))
        .map((it) => {
          const o = it as Obj;
          return {
            title: pyStr(truthy(o.title) ? o.title : orDefault(o.text, '')),
            meta: pyStr(orDefault(o.meta, '')),
            text: pyStr(orDefault(o.text, '')),
          };
        }),
    });
  });
  return {
    title,
    subtitle,
    brand,
    date: pyStr(orDefault(data.date, localTodayIso())),
    sections: normSections,
    cta: pyStr(orDefault(data.cta, '左右滑看下一页 · 点卡片展开')),
    extra: data.extra && typeof data.extra === 'object' && !Array.isArray(data.extra) ? data.extra : {},
  };
}

function templatesDir(repoRoot: string): string {
  return path.join(repoRoot, 'tools', 'interactive-pack', 'templates');
}

function writeMultifile(out: string, payload: Obj, repoRoot: string): void {
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'data.json'), JSON.stringify(payload, null, 2) + '\n', 'utf-8');
  const t = templatesDir(repoRoot);
  const css = fs.readFileSync(path.join(t, 'card.css'), 'utf-8');
  const js = fs.readFileSync(path.join(t, 'card.js'), 'utf-8');
  let html = fs.readFileSync(path.join(t, 'card.index.html'), 'utf-8');
  html = replaceLiteral(html, '{{TITLE}}', escapeHtml(payload.title));
  html = replaceLiteral(html, '{{BRAND}}', escapeHtml(payload.brand));
  html = replaceLiteral(html, '{{SUBTITLE}}', escapeHtml(payload.subtitle));
  html = replaceLiteral(html, '{{CTA}}', escapeHtml(payload.cta));
  html = replaceLiteral(html, '{{DATE}}', escapeHtml(payload.date));
  fs.writeFileSync(path.join(out, 'style.css'), css, 'utf-8');
  const boot = 'window.__PACK_DATA__ = ' + pyJsonDumpsCompact(payload) + ';\n' + js;
  fs.writeFileSync(path.join(out, 'app.js'), boot, 'utf-8');
  fs.writeFileSync(path.join(out, 'index.html'), html, 'utf-8');
}

function writeSingleHtml(out: string, payload: Obj, repoRoot: string): void {
  fs.mkdirSync(out, { recursive: true });
  const t = templatesDir(repoRoot);
  const css = fs.readFileSync(path.join(t, 'card.css'), 'utf-8');
  const js = fs.readFileSync(path.join(t, 'card.js'), 'utf-8');
  const boot = 'window.__PACK_DATA__ = ' + pyJsonDumpsCompact(payload) + ';\n' + js;
  const title = escapeHtml(payload.title);
  const brand = escapeHtml(payload.brand);
  const subtitle = escapeHtml(payload.subtitle);
  const cta = escapeHtml(payload.cta);
  const date = escapeHtml(payload.date);
  const parts = [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="UTF-8"/>',
    '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>',
    `<title>${title}</title>`,
    '<style>',
    css,
    '</style>',
    '</head>',
    '<body>',
    '<header class="top">',
    `  <div class="brand">${brand}</div>`,
    `  <h1 id="title">${title}</h1>`,
    `  <p class="sub" id="subtitle">${subtitle}</p>`,
    `  <p class="cta">${cta}</p>`,
    `  <p class="date">${date}</p>`,
    '</header>',
    '<main id="app" class="deck" aria-live="polite"></main>',
    '<nav class="dots" id="dots" aria-label="页码"></nav>',
    '<script>',
    boot,
    '</script>',
    '</body>',
    '</html>',
    '',
  ];
  fs.writeFileSync(path.join(out, 'index.html'), parts.join('\n'), 'utf-8');
}

/** 本地时间 ISO 秒级（对齐 datetime.now().isoformat(timespec="seconds")）。 */
function localNowSeconds(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${localTodayIso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function generate(
  data: Obj,
  outDir: string,
  platform = 'common',
  opts: { singleFile?: boolean | null; repoRoot?: string } = {},
): string {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const payload = normalizePayload(data);
  fs.mkdirSync(outDir, { recursive: true });

  let allowInline: boolean;
  if (platform === 'common') {
    allowInline = false;
  } else {
    const spec = getSpec(platform, repoRoot);
    allowInline = Boolean('allow_inline_script' in spec ? spec.allow_inline_script : true);
  }

  const singleFile = opts.singleFile ?? false;

  if (singleFile && !allowInline && platform !== 'common') {
    throw new Error(`${platform} 不允许内联脚本，不能生成单文件 HTML`);
  }
  if (singleFile && (platform === 'xhs' || platform === 'common')) {
    throw new Error('common/xhs 必须多文件外置 JS');
  }

  if (singleFile) writeSingleHtml(outDir, payload, repoRoot);
  else writeMultifile(outDir, payload, repoRoot);

  const meta = {
    platform,
    single_file: Boolean(singleFile),
    generated_at: localNowSeconds(),
    title: payload.title,
  };
  fs.writeFileSync(path.join(outDir, 'pack.meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf-8');
  return outDir;
}

export function loadContentFile(p: string): Obj {
  return JSON.parse(fs.readFileSync(p, 'utf-8')) as Obj;
}
