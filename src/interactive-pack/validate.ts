/** 校验离线互动包（对齐 tools/interactive-pack/src/validate.py）。 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '../shared/paths.js';
import { commonConstraints, getSpec, type Spec } from './specs.js';

const NET_PATTERNS = [
  /\bfetch\s*\(/i,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /navigator\.sendBeacon\b/,
];
const CDN_URL = /https?:\/\//i;
const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)[^>]*>/i;
const EVENT_HANDLER = /\son\w+\s*=/i;
const EVAL_PAT = /\beval\s*\(|\bnew\s+Function\b|\.wasm\b/i;
const IFRAME_PAT = /<iframe\b/i;
const ABS_ROOT = /(?:src|href)\s*=\s*["']\/[^"']+/i;

export interface Finding {
  level: string;
  code: string;
  message: string;
  path: string;
}

export interface Report {
  platform: string;
  ok: boolean;
  findings: Finding[];
}

function add(report: Report, level: string, code: string, message: string, p = ''): void {
  report.findings.push({ level, code, message, path: p });
  if (level === 'error') report.ok = false;
}

function walkFiles(root: string): string[] {
  const out: string[] = [];
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop()!;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) stack.push(full);
      else if (ent.isFile()) out.push(full);
    }
  }
  return out;
}

const TEXT_EXT = new Set(['.html', '.htm', '.js', '.css', '.json', '.svg', '.txt', '.md']);

function sizeMb(p: string): number {
  return fs.statSync(p).size / (1024 * 1024);
}

/** Python f"{x:.2f}" 风格。 */
function fixed(n: number, digits: number): string {
  return n.toFixed(digits);
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  return Number(v);
}

function boolDefault(spec: Spec, key: string, d: boolean): boolean {
  return key in spec ? Boolean(spec[key]) : d;
}

export function validateDir(rootIn: string, platform = 'common', repoRoot = findRepoRoot()): Report {
  let root = path.resolve(rootIn);
  let spec: Spec;
  if (platform === 'common') {
    spec = { ...commonConstraints(), id: 'common' };
  } else {
    spec = getSpec(platform, repoRoot);
  }
  const report: Report = { platform: String(spec.id), ok: true, findings: [] };
  const entryName = spec.entry ? String(spec.entry) : 'index.html';
  let entry = path.join(root, entryName);
  if (!fs.existsSync(entry) || !fs.statSync(entry).isFile()) {
    const nested = fs
      .readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => path.join(root, e.name, 'index.html'))
      .filter((p) => fs.existsSync(p) && fs.statSync(p).isFile());
    if (nested.length === 1) {
      root = path.dirname(nested[0]!);
      entry = nested[0]!;
    } else {
      add(report, 'error', 'missing_entry', `缺少入口文件 ${entryName}`, root);
      return report;
    }
  }

  const total = walkFiles(root).reduce((s, p) => s + fs.statSync(p).size, 0);
  const totalMb = total / (1024 * 1024);
  const zipMax = numOrNull(spec.zip_max_mb);
  if (zipMax !== null && totalMb > zipMax) {
    add(report, 'error', 'zip_too_large', `打包体积约 ${fixed(totalMb, 2)}MB，超过上限 ${spec.zip_max_mb}MB`, root);
  }

  const entryMax = numOrNull(spec.entry_html_max_mb);
  if (entryMax !== null && sizeMb(entry) > entryMax) {
    add(report, 'error', 'entry_too_large', `${path.basename(entry)} 为 ${fixed(sizeMb(entry), 3)}MB，超过上限 ${spec.entry_html_max_mb}MB`, entry);
  }

  const warnAny = numOrNull(spec.any_html_warn_mb);
  const allowInline = boolDefault(spec, 'allow_inline_script', true);
  const allowHandlers = boolDefault(spec, 'allow_inline_event_handlers', allowInline);
  const allowEval = boolDefault(spec, 'allow_eval', false);
  const allowIframe = boolDefault(spec, 'allow_iframe', false);
  const allowNet = boolDefault(spec, 'allow_network', false);
  const allowCdn = boolDefault(spec, 'allow_external_cdn', false);

  for (const p of walkFiles(root)) {
    const ext = path.extname(p).toLowerCase();
    if (!TEXT_EXT.has(ext)) continue;
    const text = fs.readFileSync(p, 'utf-8');
    const rel = path.relative(root, p);

    if ((ext === '.html' || ext === '.htm') && warnAny && sizeMb(p) > warnAny) {
      add(report, 'warn', 'html_large', `HTML ${rel} 约 ${fixed(sizeMb(p), 1)}MB，偏大`, rel);
    }
    if (!allowCdn && CDN_URL.test(text)) {
      add(report, 'error', 'external_url', '发现 http(s) 外链，离线包禁止 CDN/外网资源', rel);
    }
    if (!allowNet) {
      for (const pat of NET_PATTERNS) {
        if (pat.test(text)) {
          add(report, 'error', 'network_api', `发现网络 API：${pyPattern(pat)}`, rel);
          break;
        }
      }
    }
    if (ext === '.html' || ext === '.htm' || ext === '.js') {
      if (!allowEval && EVAL_PAT.test(text)) add(report, 'error', 'eval_forbidden', '禁止 eval / new Function / wasm', rel);
      if (!allowIframe && IFRAME_PAT.test(text)) add(report, 'error', 'iframe_forbidden', '禁止 iframe', rel);
    }
    if (ext === '.html' || ext === '.htm') {
      if (!allowInline && INLINE_SCRIPT.test(text)) add(report, 'error', 'inline_script', '该平台要求脚本外置，禁止内联 <script>', rel);
      if (!allowHandlers && EVENT_HANDLER.test(text)) add(report, 'error', 'inline_handler', '禁止内联事件属性（如 onclick=）', rel);
      if (ABS_ROOT.test(text)) add(report, 'warn', 'abs_root_path', '检测到以 / 开头的绝对路径，子路径托管下可能失效', rel);
    }
  }
  return report;
}

/** 输出与 Python re.pattern 一致的文本。 */
function pyPattern(pat: RegExp): string {
  if (pat === NET_PATTERNS[0]) return '\\bfetch\\s*\\(';
  return pat.source;
}

export function formatReport(report: Report): string {
  const lines = [`platform=${report.platform} ok=${report.ok ? 'True' : 'False'}`];
  if (!report.findings.length) {
    lines.push('  (no findings)');
    return lines.join('\n');
  }
  for (const f of report.findings) {
    const loc = f.path ? ` @ ${f.path}` : '';
    lines.push(`  [${f.level}] ${f.code}: ${f.message}${loc}`);
  }
  return lines.join('\n');
}
