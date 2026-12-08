import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * BUG-027/F2 regression: hover-zoom on the image/SVG previews must block the
 * native document-level scroll listener. Synthetic onWheel propagation calls
 * cannot do that (see react-patterns.md F2). Both previews must register a
 * NATIVE wheel listener with passive:false + stopImmediatePropagation, and
 * must NOT use a synthetic onWheel JSX attribute.
 */
const ROOT = process.cwd();

function source(rel: string): string {
  return readFileSync(resolve(ROOT, rel), "utf8").replace(/\r\n/g, "\n");
}

function codeWithoutComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("//"))
    .join("\n");
}

describe.each([
  "src/components/reader/ImagePreview.tsx",
  "src/components/reader/SVGPreview.tsx",
])("%s uses a native wheel listener for hover zoom", (rel) => {
  const text = source(rel);
  const code = codeWithoutComments(text);

  it("does not use a synthetic onWheel JSX prop", () => {
    // A local handler named `onWheel` passed to addEventListener is fine;
    // only a JSX attribute (e.g. <div onWheel={...}>) is banned.
    expect(code).not.toMatch(/<[A-Za-z][^>]*\s\bonWheel\s*=/);
  });

  it("registers a native wheel listener with passive:false", () => {
    expect(text).toMatch(/addEventListener\(\s*["']wheel["']\s*,[^)]*\{\s*passive:\s*false\s*\}\s*\)/);
  });

  it("uses stopImmediatePropagation, not a synthetic propagation call, for wheel", () => {
    expect(text).toMatch(/stopImmediatePropagation\(\)/);
  });

  it("removes the wheel listener on unmount", () => {
    expect(text).toMatch(/removeEventListener\(\s*["']wheel["']/);
  });
});
