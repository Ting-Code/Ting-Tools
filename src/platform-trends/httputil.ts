/** 对齐 httputil.get_json：UA、重试、软限速。 */
const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

let lastAt = 0;
const MIN_GAP = 0.35;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function getJson(
  url: string,
  opts: { headers?: Record<string, string>; params?: Record<string, string | number>; timeoutMs?: number; retries?: number } = {},
): Promise<unknown> {
  const retries = opts.retries ?? 3;
  const timeoutMs = opts.timeoutMs ?? 12000;
  const hdrs: Record<string, string> = {
    'User-Agent': DEFAULT_UA,
    Accept: 'application/json,text/plain,*/*',
    ...(opts.headers || {}),
  };
  let lastError: unknown = null;
  for (let attempt = 0; attempt < retries; attempt++) {
    const wait = MIN_GAP * 1000 - (Date.now() - lastAt);
    if (wait > 0) await sleep(wait);
    const u = new URL(url);
    if (opts.params) {
      for (const [k, v] of Object.entries(opts.params)) u.searchParams.set(k, String(v));
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const resp = await fetch(u, { headers: hdrs, signal: ctrl.signal });
      lastAt = Date.now();
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return await resp.json();
    } catch (exc) {
      lastError = exc;
      await sleep(600 * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
