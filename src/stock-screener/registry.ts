/** Filter registry（对齐 tools/stock-screener/src/registry.py）。 */
export type FilterFn = (row: Record<string, unknown>, params: Record<string, unknown>) => boolean;

const FILTERS = new Map<string, FilterFn>();

export function register(filterId: string, fn: FilterFn): FilterFn {
  FILTERS.set(filterId, fn);
  return fn;
}

export function getFilter(filterId: string): FilterFn {
  const fn = FILTERS.get(filterId);
  if (!fn) throw new Error(`unknown filter: ${filterId}`);
  return fn;
}

export function knownFilters(): string[] {
  return [...FILTERS.keys()].sort();
}
