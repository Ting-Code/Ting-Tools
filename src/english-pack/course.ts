/** 课程 JSON 读取与校验（对齐 tools/english-pack/src/course.py）。 */

const COURSE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SENTENCE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class CourseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CourseError';
  }
}

function asText(value: unknown, field: string): string {
  if (value == null) return '';
  if (typeof value !== 'string') throw new CourseError(`${field} 必须是字符串`);
  return value.trim();
}

function requireText(value: unknown, field: string): string {
  const text = asText(value, field);
  if (!text) throw new CourseError(`缺少 ${field}`);
  return text;
}

/** Python 用 str.casefold()；toLowerCase 对 ß 等字符不等价，补一层常见折叠。 */
function fold(text: string): string {
  return text.toLowerCase().replaceAll('ß', 'ss');
}

function wordInSentence(word: string, sentence: string): boolean {
  return fold(sentence).includes(fold(word));
}

export function normalizeWords(
  rawWords: unknown,
  sentenceEn: string,
  where: string,
): Array<{ text: string; meaning: string }> {
  const wordsIn = rawWords == null ? [] : rawWords;
  if (!Array.isArray(wordsIn)) throw new CourseError(`${where} 的 words 必须是列表`);
  const words: Array<{ text: string; meaning: string }> = [];
  const seen = new Set<string>();
  wordsIn.forEach((item, idx) => {
    const i = idx + 1;
    let text = '';
    let meaning = '';
    if (typeof item === 'string') {
      text = item.trim();
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      text = asText(obj.text, `${where} 第 ${i} 个词条 text`);
      meaning = asText(obj.meaning, `${where} 第 ${i} 个词条 meaning`);
    } else {
      throw new CourseError(`${where} 第 ${i} 个词条格式不对`);
    }
    if (!text) throw new CourseError(`${where} 第 ${i} 个词条缺少 text`);
    const key = fold(text);
    if (seen.has(key)) throw new CourseError(`${where} 词条重复：${text}`);
    seen.add(key);
    if (!wordInSentence(text, sentenceEn)) {
      throw new CourseError(`${where} 词条「${text}」未出现在英文原句中`);
    }
    words.push({ text, meaning });
  });
  return words;
}

export function normalizeSentence(raw: unknown, index: number): Record<string, unknown> {
  const where = `第 ${index} 句`;
  if (!raw || typeof raw !== 'object') throw new CourseError(`${where} 不是对象`);
  const obj = raw as Record<string, unknown>;
  const sentenceId = requireText(obj.id, `${where} id`);
  if (!SENTENCE_ID_RE.test(sentenceId)) {
    throw new CourseError(`${where} id 只能用小写字母、数字和连字符：${sentenceId}`);
  }
  const en = requireText(obj.en, `${where} en`);
  const zh = requireText(obj.zh, `${where} zh`);
  const audio = asText(obj.audio, `${where} audio`);
  if (audio) {
    const parts = audio.split(/[\\/]+/).filter(Boolean);
    const absolute = /^[\\/]/.test(audio) || /^[A-Za-z]:/.test(audio);
    if (absolute || parts.includes('..')) {
      throw new CourseError(`${where} audio 必须是相对路径，且不能包含 ..`);
    }
  }
  return {
    id: sentenceId,
    en,
    zh,
    note: asText(obj.note, `${where} note`),
    audio,
    words: normalizeWords(obj.words, en, where),
  };
}

export function normalizeCourse(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object') throw new CourseError('课程 JSON 根节点必须是对象');
  const obj = data as Record<string, unknown>;
  const courseId = requireText(obj.id, 'id');
  if (!COURSE_ID_RE.test(courseId)) {
    throw new CourseError(`课程 id 只能用小写字母、数字和连字符：${courseId}`);
  }
  const rawSentences = obj.sentences;
  if (!Array.isArray(rawSentences) || !rawSentences.length) {
    throw new CourseError('课程需要非空的 sentences 列表');
  }
  const sentences: Record<string, unknown>[] = [];
  const seenIds = new Set<string>();
  rawSentences.forEach((raw, idx) => {
    const sentence = normalizeSentence(raw, idx + 1);
    const sid = String(sentence.id);
    if (seenIds.has(sid)) throw new CourseError(`句子 id 重复：${sid}`);
    seenIds.add(sid);
    sentences.push(sentence);
  });
  return {
    id: courseId,
    title: requireText(obj.title, 'title'),
    subtitle: asText(obj.subtitle, 'subtitle') || '一句一句听，再跟读',
    description: asText(obj.description, 'description'),
    sentences,
  };
}

export function loadCourseFromText(text: string): Record<string, unknown> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new CourseError(`课程 JSON 无法解析：${String(err)}`);
  }
  return normalizeCourse(data);
}
