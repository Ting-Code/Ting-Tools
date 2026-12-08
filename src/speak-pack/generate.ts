/** 口播 / 跟读 9:16 页生成（对齐 speak-pack/scripts/generate_speak_html.py）。 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '../shared/paths.js';

const BAD_CHARS = new Set(['\\', '/', ':', '*', '?', '"', '<', '>', '|']);

/** 对齐 tools/speak-pack/src/episode_path.py 的 _slug。 */
function slug(text: string): string {
  const kept = [...text.trim()].filter((ch) => !BAD_CHARS.has(ch)).join('');
  const joined = kept.split(/\s+/u).filter(Boolean).join('');
  return joined || '未命名';
}

/** 本地时区的今天（对齐 Python date.today()，不用 UTC）。 */
function localTodayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** episodes/<niche>/YYYY-MM-DD_<theme>/ */
function episodeDir(niche: string, day: string, theme: string, repoRoot: string): string {
  return path.join(repoRoot, 'episodes', niche, `${day}_${slug(theme)}`);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}


/** 字面替换：String.replace 会把替换串里的 $& / $' / $` 当特殊模式，Python str.replace 不会。 */
function replaceLiteral(html: string, token: string, value: string): string {
  return html.split(token).join(value);
}

export function loadSpeakPayload(raw: unknown): { slides: Record<string, unknown>[]; meta: Record<string, unknown> } {
  if (!raw || typeof raw !== 'object') throw new Error('JSON 根节点必须是对象');
  const data = raw as Record<string, unknown>;
  const slidesIn = data.slides;
  if (!Array.isArray(slidesIn) || !slidesIn.length) throw new Error('JSON 需要非空的 slides 列表');
  const clean: Record<string, unknown>[] = [];
  slidesIn.forEach((item, idx) => {
    const i = idx + 1;
    if (!item || typeof item !== 'object') throw new Error(`第 ${i} 页不是对象`);
    const rawSlide = item as Record<string, unknown>;
    const words: Array<{ text: string; meaning: string }> = [];
    for (const w of (rawSlide.words as unknown[]) || []) {
      if (typeof w === 'string') words.push({ text: w, meaning: '' });
      else if (w && typeof w === 'object') {
        const obj = w as Record<string, unknown>;
        const text = String(obj.text || '').trim();
        if (text) words.push({ text, meaning: String(obj.meaning || '').trim() });
      }
    }
    clean.push({
      title: String(rawSlide.title || `第 ${i} 页`).trim(),
      tag: String(rawSlide.tag || rawSlide.title || `第 ${i} 页`).trim(),
      script: String(rawSlide.script || '').replace(/\s+$/u, ''),
      en: String(rawSlide.en || '').trim(),
      zh: String(rawSlide.zh || '').trim(),
      attr: String(rawSlide.attr || '').trim(),
      words,
    });
  });
  return { slides: clean, meta: data };
}

export function renderSpeakHtml(
  slides: Record<string, unknown>[],
  opts: { title: string; subtitle: string; date: string; template: string; nav: string },
): string {
  let html = opts.template;
  let slidesJson = JSON.stringify(slides, null, 2);
  slidesJson = slidesJson.replace(/<\/script/gi, '<\\/script');
  html = replaceLiteral(html, '__TITLE__', escapeHtml(opts.title));
  html = replaceLiteral(html, '__SUBTITLE__', escapeHtml(opts.subtitle));
  html = replaceLiteral(html, '__DATE__', escapeHtml(opts.date));
  html = replaceLiteral(html, '__SLIDES_JSON__', slidesJson);
  html = replaceLiteral(html, '__SPEAK_NAV__', opts.nav);
  return html;
}

export function writeSpeakEpisode(opts: {
  jsonPath: string;
  theme?: string;
  date?: string;
  niche?: string;
  title?: string;
  subtitle?: string;
  outDir?: string;
  repoRoot?: string;
}): string {
  const repoRoot = opts.repoRoot ?? findRepoRoot();
  const src = path.resolve(opts.jsonPath);
  if (!fs.existsSync(src)) throw new Error(`找不到稿件：${src}`);
  const payloadRaw = JSON.parse(fs.readFileSync(src, 'utf-8'));
  const { slides, meta } = loadSpeakPayload(payloadRaw);
  const day =
    opts.date ||
    (typeof meta.date === 'string' ? meta.date : null) ||
    localTodayIso();
  const theme = String(opts.theme || meta.theme || meta.title || '口播').trim();
  const niche = String(opts.niche || meta.niche || 'english').trim() || 'english';
  const title = String(opts.title || meta.title || theme).trim();
  const subtitle = String(opts.subtitle || meta.subtitle || '每天一句，整句跟读').trim();
  const outDir = opts.outDir
    ? path.resolve(opts.outDir)
    : episodeDir(niche, day, theme, repoRoot);
  fs.mkdirSync(outDir, { recursive: true });
  const packSrc = path.join(repoRoot, 'tools', 'speak-pack', 'src');
  const html = renderSpeakHtml(slides, {
    title,
    subtitle,
    date: day,
    template: fs.readFileSync(path.join(packSrc, '_speak_template.html'), 'utf-8'),
    nav: fs.readFileSync(path.join(packSrc, '_speak_nav.js'), 'utf-8'),
  });
  const htmlPath = path.join(outDir, 'index.html');
  fs.writeFileSync(htmlPath, html, 'utf-8');
  const metaOut = {
    tool: 'speak-pack',
    theme,
    date: day,
    niche,
    title,
    subtitle,
    source: src,
    pages: slides.length,
  };
  fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(metaOut, null, 2) + '\n', 'utf-8');
  return htmlPath;
}
