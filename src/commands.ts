/**
 * 命令目录：TypeScript 统一入口。
 */

export interface Subcommand {
  name: string;
  summary: string;
  /** migrated = TS 可跑 */
  status?: 'migrated' | 'python';
}

export interface Group {
  name: string;
  summary: string;
  aliases: string[];
  subcommands: Subcommand[];
}

export const GROUPS: Group[] = [
  {
    name: 'stock-data',
    summary: '取数库（通达信 .day / 东财缓存同步）',
    aliases: [],
    subcommands: [
      { name: 'day', summary: '只读打印通达信日线摘要（不复权）', status: 'migrated' },
      { name: 'sync-em', summary: '东财财报/分红/汇率/全市场季度同步（写 parquet）', status: 'migrated' },
    ],
  },
  {
    name: 'screen',
    summary: '录屏 HTML（tools/screen-pack）',
    aliases: ['screen-pack'],
    subcommands: [
      { name: 'stock', summary: '单股 9:16 录屏页（须 --out）', status: 'migrated' },
      { name: 'etf', summary: '头部 ETF 持有规模 9:16 录屏页（须 --out）', status: 'migrated' },
      { name: 'sector', summary: '板块分析录屏页', status: 'migrated' },
      { name: 'hstech', summary: '恒生科技板块 PE 录屏页', status: 'migrated' },
      { name: 'splice-etf', summary: '把 A/港成分股估值页拼进 ETF 期', status: 'migrated' },
    ],
  },
  {
    name: 'screener',
    summary: '选股与 PE/基本面分析（tools/stock-screener）',
    aliases: ['stock-screener'],
    subcommands: [
      { name: 'analyze', summary: '官方 PE/PB 快照 + 可选 --html 估值页', status: 'migrated' },
      { name: 'valuation-group', summary: '多股估值总览页', status: 'migrated' },
      { name: 'div-yield', summary: '全 A 股息率', status: 'migrated' },
      { name: 'etf-share', summary: 'ETF 份额页；--refresh 外网补周（TS）', status: 'migrated' },
      { name: 'run', summary: '按 YAML 配置做日线筛选', status: 'migrated' },
      { name: 'low-valuation', summary: '低估值筛选；--refresh-financials 同步 em_market', status: 'migrated' },
    ],
  },
  {
    name: 'trends',
    summary: '跨平台热度（tools/platform-trends）',
    aliases: ['platform-trends'],
    subcommands: [
      { name: 'analyze', summary: '跨平台热度摘要；--json/--html 9:16', status: 'migrated' },
      { name: 'fetch', summary: '抓取 B站/微博/抖音热榜', status: 'migrated' },
    ],
  },
  {
    name: 'interactive',
    summary: '互动离线包（tools/interactive-pack）',
    aliases: ['interactive-pack'],
    subcommands: [
      { name: 'specs', summary: '打印内置平台规范 JSON', status: 'migrated' },
      { name: 'validate', summary: '校验目录是否符合平台规范', status: 'migrated' },
      { name: 'generate', summary: '生成离线互动包（须 --out）', status: 'migrated' },
      { name: 'pack', summary: '校验并打 zip', status: 'migrated' },
    ],
  },
  {
    name: 'speak',
    summary: '口播 / 跟读录屏（tools/speak-pack）',
    aliases: ['speak-pack'],
    subcommands: [
      { name: 'generate', summary: '口播 / 跟读 9:16 录屏页', status: 'migrated' },
      { name: 'serve', summary: '用 http 预览口播期次目录', status: 'migrated' },
    ],
  },
  {
    name: 'english',
    summary: '自用英语跟读练习（tools/english-pack）',
    aliases: ['english-pack'],
    subcommands: [
      { name: 'generate', summary: '英语跟读练习页', status: 'migrated' },
      { name: 'serve', summary: '用 http 预览英语跟读练习页', status: 'migrated' },
    ],
  },
];

export function findGroup(name: string): Group | undefined {
  return GROUPS.find((g) => g.name === name || g.aliases.includes(name));
}
