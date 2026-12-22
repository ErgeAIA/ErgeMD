import type { KatexRuntime } from "./katexRuntime";

let katexRuntime: KatexRuntime | null = null;
let katexPromise: Promise<KatexRuntime> | null = null;
let katexNeeded = false;

/** 渲染层发现公式语法时登记，供导出流程确认是否需要等待 KaTeX。 */
export function markKatexNeeded(): void {
  katexNeeded = true;
}

export function isKatexNeeded(): boolean {
  return katexNeeded;
}

/** 懒加载 KaTeX 运行时与样式；普通无公式文档不会触发该分块。 */
export function loadKatexRuntime(): Promise<KatexRuntime> {
  if (katexRuntime) return Promise.resolve(katexRuntime);
  if (!katexPromise) {
    katexPromise = import("./katexRuntime")
      .then((mod) => {
        katexRuntime = mod.default;
        return mod.default;
      })
      .catch((err) => {
        katexPromise = null;
        throw err;
      });
  }
  return katexPromise;
}

export function getLoadedKatexRuntime(): KatexRuntime | null {
  return katexRuntime;
}

const INLINE_MATH = /(^|[^\\$])\$(?![\s\d$])[^$\n]*?[^\s$]\$/;

/** 判断一段 Markdown 源码是否可能包含公式（块级 $$ 或行内 $...$）。 */
export function hasMathSyntax(raw: string): boolean {
  if (!raw.includes("$")) return false;
  if (raw.includes("$$")) return true;
  return INLINE_MATH.test(raw);
}
