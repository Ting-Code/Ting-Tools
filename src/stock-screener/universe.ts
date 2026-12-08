/** 股票池（对齐 universe.py）。exclude_st 时用通达信本地简称（不走 akshare load_name_map）。 */
import { classifyBoard, listDayFiles } from '../stock-data/tdx-day.js';
import { loadSecurityNames } from '../stock-data/names.js';
import { tdxVipdoc } from '../stock-data/paths.js';

export function isStName(name: string): boolean {
  const n = name.toUpperCase().replace(/ /g, '');
  return n.includes('ST') || n.startsWith('*') || name.includes('退');
}

export function buildUniverse(
  vipdoc: string | null | undefined,
  uniCfg: Record<string, unknown>,
): Array<Record<string, unknown>> {
  const boards = new Set((uniCfg.boards as string[]) || ['main', 'chinext', 'star', 'bse']);
  const excludeIndex = uniCfg.exclude_index !== false;
  const excludeSt = uniCfg.exclude_st !== false;
  const names = excludeSt ? loadSecurityNames() : new Map<string, string>();
  const items: Array<Record<string, unknown>> = [];
  for (const f of listDayFiles(vipdoc)) {
    let board = classifyBoard(f.market, f.code);
    if (board == null) {
      if (excludeIndex) continue;
      board = 'other' as never;
    }
    if (!boards.has(board as string)) continue;
    const name = names.get(f.code) || '';
    if (excludeSt && name && isStName(name)) continue;
    items.push({
      market: f.market,
      code: f.code,
      symbol: `${f.market}${f.code}`,
      name,
      board,
      path: f.path,
    });
  }
  return items;
}
