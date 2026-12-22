import { describe, expect, it } from "vitest";
import { hasMathSyntax } from "./katexLoader";
import {
  highlightCodeAsync,
  highlightCodeSyncIfCached,
} from "./highlightLoader";

describe("katexLoader.hasMathSyntax", () => {
  it("detects block and inline math", () => {
    expect(hasMathSyntax("$$\nE = mc^2\n$$")).toBe(true);
    expect(hasMathSyntax("公式 $a^2 + b^2 = c^2$ 结束")).toBe(true);
  });

  it("ignores plain text, escaped dollars and currency", () => {
    expect(hasMathSyntax("普通段落没有公式")).toBe(false);
    expect(hasMathSyntax("转义 \\$x\\$ 不是公式")).toBe(false);
    expect(hasMathSyntax("价格 $5 与 $10")).toBe(false);
  });
});

describe("highlightLoader lazy loading", () => {
  it("returns null before runtime is loaded and caches after loading", async () => {
    const code = "const answer = 42;";
    expect(highlightCodeSyncIfCached(code, "javascript")).toBeNull();
    const html = await highlightCodeAsync(code, "javascript");
    expect(html).toContain("hljs-keyword");
    expect(highlightCodeSyncIfCached(code, "javascript")).toBe(html);
    await expect(highlightCodeAsync(code, "javascript")).resolves.toBe(html);
  });
});
