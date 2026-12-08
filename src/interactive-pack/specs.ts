/** 平台规范（对齐 tools/interactive-pack/src/specs.py）。 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '../shared/paths.js';

export const PLATFORMS = ['douyin', 'bilibili', 'xhs'] as const;

export type Spec = Record<string, unknown> & { id: string };

const ALIASES: Record<string, string> = {
  dy: 'douyin',
  抖音: 'douyin',
  bili: 'bilibili',
  b站: 'bilibili',
  toy: 'bilibili',
  red: 'xhs',
  xiaohongshu: 'xhs',
  小红书: 'xhs',
};

let cached: Record<string, Record<string, unknown>> | null = null;

export function specsPath(repoRoot = findRepoRoot()): string {
  return path.join(repoRoot, 'tools', 'interactive-pack', 'src', 'platform_specs.json');
}

export function loadSpecs(repoRoot = findRepoRoot()): Record<string, Record<string, unknown>> {
  if (!cached) {
    cached = JSON.parse(fs.readFileSync(specsPath(repoRoot), 'utf-8')) as Record<string, Record<string, unknown>>;
  }
  return cached;
}

export function getSpec(platform: string, repoRoot = findRepoRoot()): Spec {
  let key = platform.trim().toLowerCase();
  key = ALIASES[key] ?? key;
  const specs = loadSpecs(repoRoot);
  if (!(key in specs)) {
    throw new Error(`unknown platform: '${platform}'; choose from ${PLATFORMS.join(', ')}`);
  }
  return { id: key, ...specs[key] };
}

/** 三端交集。 */
export function commonConstraints(): Spec {
  return {
    id: 'common',
    entry: 'index.html',
    allow_inline_script: false,
    allow_inline_event_handlers: false,
    allow_network: false,
    allow_external_cdn: false,
    allow_external_nav: false,
    allow_eval: false,
    allow_iframe: false,
    prefer_multi_file: true,
    zip_max_mb: 8,
    entry_html_max_mb: 1,
    notes: [
      '三端交集：外置 JS/CSS、无网络、无 eval/iframe、入口 index.html',
      'zip 按抖音 8MB 控；入口 HTML 按 B 站 1MB 控',
    ],
  };
}
