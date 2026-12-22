import type { Highlighter } from "./highlightRuntime";

export const HIGHLIGHT_CACHE_MAX = 200;

const highlightCache = new Map<string, string>();
let highlighter: Highlighter | null = null;
let highlighterPromise: Promise<Highlighter> | null = null;

/** 懒加载 highlight.js 运行时及语言包；入口不静态引用该分块。 */
export function loadHighlighter(): Promise<Highlighter> {
  if (highlighter) return Promise.resolve(highlighter);
  if (!highlighterPromise) {
    highlighterPromise = import("./highlightRuntime")
      .then((mod) => {
        highlighter = mod.default;
        return mod.default;
      })
      .catch((err) => {
        highlighterPromise = null;
        throw err;
      });
  }
  return highlighterPromise;
}

function cacheSet(key: string, value: string): void {
  highlightCache.set(key, value);
  if (highlightCache.size > HIGHLIGHT_CACHE_MAX) {
    const oldestKey = highlightCache.keys().next().value;
    if (oldestKey !== undefined) highlightCache.delete(oldestKey);
  }
}

export function isHighlighterLoaded(): boolean {
  return highlighter !== null;
}

export function peekHighlightedCode(
  code: string,
  language: string,
): string | null {
  return highlightCache.get(`${language}:${code}`) ?? null;
}

function computeHighlight(
  hljs: Highlighter,
  code: string,
  language: string,
  cacheKey: string,
): string {
  try {
    const result =
      language && hljs.getLanguage(language)
        ? hljs.highlight(code, { language }).value
        : hljs.highlightAuto(code).value;
    cacheSet(cacheKey, result);
    return result;
  } catch {
    return code;
  }
}

/** 当前已加载且命中缓存时同步返回，避免后续重渲染闪烁 */
export function highlightCodeSyncIfCached(
  code: string,
  language: string,
): string | null {
  const cached = peekHighlightedCode(code, language);
  if (cached !== null) return cached;
  if (!highlighter) return null;
  return computeHighlight(highlighter, code, language, `${language}:${code}`);
}

export async function highlightCodeAsync(
  code: string,
  language: string,
): Promise<string> {
  const cacheKey = `${language}:${code}`;
  const cached = highlightCache.get(cacheKey);
  if (cached !== undefined) return cached;
  // 先查内存实例，避免已加载后仍走 Promise 微任务
  if (highlighter) {
    return computeHighlight(highlighter, code, language, cacheKey);
  }
  const hljs = await loadHighlighter();
  const cachedAfterLoad = highlightCache.get(cacheKey);
  if (cachedAfterLoad !== undefined) return cachedAfterLoad;
  return computeHighlight(hljs, code, language, cacheKey);
}
