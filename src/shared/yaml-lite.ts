/**
 * 极简 YAML 子集解析：够跑 stock-screener 配置（映射 / 列表 / 标量 / 缩进）。
 * 不支持锚点、多文档、复杂流式集合。复杂 YAML 请先转 JSON。
 */
export function parseYamlLite(text: string): unknown {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  type Tok = { indent: number; raw: string; line: number };
  const toks: Tok[] = [];
  for (let i = 0; i < lines.length; i++) {
    const raw0 = lines[i]!;
    const trimmed = raw0.replace(/\s+#.*$/, '');
    if (!trimmed.trim()) continue;
    const indent = raw0.match(/^\s*/)?.[0].length ?? 0;
    const raw = trimmed.trimEnd();
    if (raw.trimStart().startsWith('#')) continue;
    toks.push({ indent, raw: raw.trimStart(), line: i + 1 });
  }

  function parseValue(s: string): unknown {
    if (s === 'null' || s === '~' || s === '') return null;
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (/^-?\d+$/.test(s)) return Number(s);
    if (/^-?\d+\.\d+$/.test(s)) return Number(s);
    if (
      (s.startsWith('"') && s.endsWith('"')) ||
      (s.startsWith("'") && s.endsWith("'"))
    ) {
      return s.slice(1, -1);
    }
    return s;
  }

  function parseBlock(start: number, minIndent: number): { value: unknown; next: number } {
    if (start >= toks.length) return { value: null, next: start };
    const first = toks[start]!;
    if (first.indent < minIndent) return { value: null, next: start };

    // sequence?
    if (first.raw.startsWith('- ')) {
      const arr: unknown[] = [];
      let i = start;
      while (i < toks.length && toks[i]!.indent === first.indent && toks[i]!.raw.startsWith('- ')) {
        const rest = toks[i]!.raw.slice(2).trim();
        if (!rest) {
          // nested block under this dash
          const child = parseBlock(i + 1, first.indent + 1);
          arr.push(child.value);
          i = child.next;
          continue;
        }
        if (rest.includes(':') && !rest.startsWith('"') && !rest.startsWith("'")) {
          // inline map start: "id: min_amount" then maybe nested
          const key = rest.slice(0, rest.indexOf(':')).trim();
          const after = rest.slice(rest.indexOf(':') + 1).trim();
          const obj: Record<string, unknown> = {};
          if (after === '') {
            const child = parseBlock(i + 1, first.indent + 1);
            obj[key] = child.value;
            i = child.next;
          } else {
            obj[key] = parseValue(after);
            i++;
            // more nested keys at indent > first.indent
            while (i < toks.length && toks[i]!.indent > first.indent && !toks[i]!.raw.startsWith('- ')) {
              const t = toks[i]!;
              const ci = t.raw.indexOf(':');
              if (ci < 0) throw new Error(`YAML L${t.line}: 期望 key:`);
              const k = t.raw.slice(0, ci).trim();
              const v = t.raw.slice(ci + 1).trim();
              if (v === '') {
                const child = parseBlock(i + 1, t.indent + 1);
                obj[k] = child.value;
                i = child.next;
              } else {
                obj[k] = parseValue(v);
                i++;
              }
            }
          }
          arr.push(obj);
          continue;
        }
        arr.push(parseValue(rest));
        i++;
      }
      return { value: arr, next: i };
    }

    // mapping
    const obj: Record<string, unknown> = {};
    let i = start;
    while (i < toks.length && toks[i]!.indent === first.indent && !toks[i]!.raw.startsWith('- ')) {
      const t = toks[i]!;
      const ci = t.raw.indexOf(':');
      if (ci < 0) throw new Error(`YAML L${t.line}: 期望 key:`);
      const k = t.raw.slice(0, ci).trim();
      const v = t.raw.slice(ci + 1).trim();
      if (v === '') {
        const child = parseBlock(i + 1, t.indent + 1);
        obj[k] = child.value;
        i = child.next;
      } else {
        obj[k] = parseValue(v);
        i++;
      }
    }
    return { value: obj, next: i };
  }

  if (!toks.length) return {};
  const { value, next } = parseBlock(0, toks[0]!.indent);
  if (next < toks.length) {
    throw new Error(`YAML L${toks[next]!.line}: 多余内容（缩进或语法不支持）`);
  }
  return value;
}

export function loadConfigText(text: string, pathHint = ''): Record<string, unknown> {
  const trimmed = text.trim();
  if (!trimmed) return {};
  if (pathHint.endsWith('.json') || trimmed.startsWith('{')) {
    return JSON.parse(text) as Record<string, unknown>;
  }
  const v = parseYamlLite(text);
  if (v == null || typeof v !== 'object' || Array.isArray(v)) {
    throw new Error('配置根节点必须是映射对象');
  }
  return v as Record<string, unknown>;
}
