import { describe, expect, it } from "vitest";
import { countWords } from "./wordCount";

/** 旧实现的等价参考：保持既有界面字数口径不随实现优化漂移 */
function legacyCountWords(text: string): number {
  if (!text) return 0;

  let count = 0;
  const cjkRegex = /[\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffef]/g;
  const cjkMatches = text.match(cjkRegex);
  if (cjkMatches) {
    count += cjkMatches.length;
  }

  const nonCjkText = text.replace(cjkRegex, " ");
  const wordRegex = /[a-zA-Z0-9]+/g;
  const wordMatches = nonCjkText.match(wordRegex);
  if (wordMatches) {
    count += wordMatches.length;
  }
  return count;
}

const SAMPLES = [
  "",
  "hello world",
  "hello-world",
  "foo_bar baz",
  "123 456",
  "a1b2c3",
  "hello,world!",
  "你好世界",
  "你好 world",
  "ＡＢＣ",
  "café",
  "😀 emoji",
  "A\r\nB\nC",
  "\u3000\u3001\u303f",
  "\uff01\uff21",
  "\uf900",
  "node.js v2.0",
  "中文123英文abc",
  " \t\n ",
  "한글 test",
];

describe("countWords", () => {
  it("matches the legacy counting semantics on representative samples", () => {
    for (const sample of SAMPLES) {
      expect(countWords(sample), JSON.stringify(sample)).toBe(
        legacyCountWords(sample),
      );
    }
  });

  it("counts CJK chars and ASCII words separately", () => {
    expect(countWords("你好 world")).toBe(3);
    expect(countWords("中文123英文abc")).toBe(6);
    expect(countWords("foo-bar baz")).toBe(3);
    expect(countWords("😀 emoji")).toBe(1);
  });

  it("returns 0 for empty text", () => {
    expect(countWords("")).toBe(0);
  });

  it("matches the Rust golden values used by document sessions", () => {
    // 与 src-tauri/tests/word_count.rs 的 parity_with_frontend_display_rules 对齐
    const golden: [string, number][] = [
      ["", 0],
      ["hello world", 2],
      ["hello-world", 2],
      ["foo_bar baz", 3],
      ["123 456", 2],
      ["a1b2c3", 1],
      ["hello,world!", 2],
      ["你好世界", 4],
      ["你好 world", 3],
      ["ＡＢＣ", 3],
      ["café", 1],
      ["😀 emoji", 1],
      ["A\r\nB\nC", 3],
      ["\u3000\u3001\u303f", 3],
      ["\uff01\uff21", 2],
      ["\uf900", 0],
      ["node.js v2.0", 4],
      ["中文123英文abc", 6],
      [" \t\n ", 0],
      ["한글 test", 1],
    ];
    for (const [sample, expected] of golden) {
      expect(countWords(sample), JSON.stringify(sample)).toBe(expected);
    }
  });
});
