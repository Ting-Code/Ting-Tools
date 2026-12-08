/** 把课程 JSON 灌进练习页模板（对齐 english-pack/src/generate.py）。 */
import fs from 'node:fs';
import path from 'node:path';
import { CourseError, loadCourseFromText } from './course.js';
import { findRepoRoot } from '../shared/paths.js';

function escapeScript(text: string): string {
  return text.replace(/<\/script/gi, '<\\/script');
}


/** 字面替换：String.replace 会把替换串里的 $& / $' / $` 当特殊模式，Python str.replace 不会。 */
function replaceLiteral(html: string, token: string, value: string): string {
  return html.split(token).join(value);
}

export function englishPackSrc(repoRoot = findRepoRoot()): string {
  return path.join(repoRoot, 'tools', 'english-pack', 'src');
}

export function renderPractice(
  course: Record<string, unknown>,
  opts: { template: string; css: string; js: string },
): string {
  let html = opts.template;
  const payload = JSON.stringify(course, null, 2);
  const title = `${String(course.title)} · 跟读练习`;
  html = replaceLiteral(html, '__PAGE_TITLE__', title);
  html = replaceLiteral(html, '__PRACTICE_CSS__', opts.css);
  html = replaceLiteral(html, '__COURSE_JSON__', escapeScript(payload));
  html = replaceLiteral(html, '__PRACTICE_JS__', opts.js);
  return html;
}

function copyAudioFiles(
  course: Record<string, unknown>,
  sourceRoot: string,
  destDir: string,
): void {
  const sentences = course.sentences as Array<Record<string, unknown>>;
  const rootResolved = path.resolve(sourceRoot);
  const destResolved = path.resolve(destDir);
  for (const sentence of sentences) {
    const rel = String(sentence.audio || '');
    if (!rel) continue;
    const src = path.resolve(sourceRoot, rel);
    const dest = path.resolve(destDir, rel);
    if (!src.startsWith(rootResolved + path.sep) && src !== rootResolved) {
      throw new CourseError(`音频路径超出课程目录：${rel}`);
    }
    if (!dest.startsWith(destResolved + path.sep) && dest !== destResolved) {
      throw new CourseError(`音频输出路径不合法：${rel}`);
    }
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) {
      throw new CourseError(`找不到本地音频：${src}`);
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

export function writePractice(coursePath: string, destDir: string, repoRoot = findRepoRoot()): string {
  const source = path.resolve(coursePath);
  if (!fs.existsSync(source) || !fs.statSync(source).isFile()) {
    throw new CourseError(`找不到课程文件：${source}`);
  }
  const course = loadCourseFromText(fs.readFileSync(source, 'utf-8'));
  const outDir = path.resolve(destDir);
  fs.mkdirSync(outDir, { recursive: true });
  const srcDir = englishPackSrc(repoRoot);
  const html = renderPractice(course, {
    template: fs.readFileSync(path.join(srcDir, '_practice_template.html'), 'utf-8'),
    css: fs.readFileSync(path.join(srcDir, '_practice.css'), 'utf-8'),
    js: fs.readFileSync(path.join(srcDir, '_practice.js'), 'utf-8'),
  });
  const htmlPath = path.join(outDir, 'index.html');
  fs.writeFileSync(htmlPath, html, 'utf-8');
  copyAudioFiles(course, path.dirname(source), outDir);
  const meta = {
    tool: 'english-pack',
    course_id: course.id,
    title: course.title,
    sentences: (course.sentences as unknown[]).length,
    source,
  };
  fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf-8');
  return htmlPath;
}
