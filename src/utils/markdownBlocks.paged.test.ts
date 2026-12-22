import { describe, expect, it } from "vitest";
import {
  createPagedChunkedParser,
  parseMarkdownBlocksChunked,
} from "./markdownBlocks";

const SAMPLE = `---
title: demo
---
# 标题一

段落一
续行

## 标题二

- 列表一
- 列表二
  续行

> 引用
> 第二行

| a | b |
| --- | --- |
| 1 | 2 |

\`\`\`ts
const x = 1;
\`\`\`

$$
x^2
$$

[ref]: https://example.com

标题三
===

尾段落。
`;

describe("createPagedChunkedParser", () => {
  it("matches in-memory chunked parsing even when pages are tiny", async () => {
    const lines = SAMPLE.split(/\r?\n/);
    const performanceConfig = {
      virtualThreshold: 1000,
      chunkedThreshold: 10000,
      initialParseLines: 7,
      chunkSize: 6,
      maxCacheSize: 10,
      virtualOverscan: 5,
    };
    const expected = parseMarkdownBlocksChunked(SAMPLE, {
      performanceConfig,
    });
    const expectedBlocks = [...expected.initialBlocks];
    const expectedToc = [...expected.initialTocItems];
    let expectedDone = false;
    while (!expectedDone) {
      const next = expected.parseNextChunk(expectedBlocks.length);
      expectedBlocks.push(...next.blocks);
      expectedToc.push(...next.tocItems);
      expectedDone = next.done;
    }

    const requests: Array<{ start: number; count: number }> = [];
    const fetchLines = async (startLine: number, count: number) => {
      requests.push({ start: startLine, count });
      // 提供方负责聚合底层分页（见 fetchDocumentLinesRange），这里返回完整窗口
      return lines.slice(startLine, startLine + count);
    };
    const paged = await createPagedChunkedParser({
      totalLines: lines.length,
      docFingerprint: `test:${lines.length}:${SAMPLE.length}`,
      performanceConfig,
      fetchLines,
    });
    const blocks = [...paged.initialBlocks];
    const toc = [...paged.initialTocItems];
    let done = false;
    while (!done) {
      const next = await paged.parseNextChunk(blocks.length);
      blocks.push(...next.blocks);
      toc.push(...next.tocItems);
      done = next.done;
    }

    expect(blocks).toEqual(expectedBlocks);
    expect(toc).toEqual(expectedToc);
    expect(paged.referenceDefinitions).toBe(expected.referenceDefinitions);
    expect(paged.totalLines).toBe(lines.length);
    // 按块按需拉取窗口（含 1 行前瞻），不会一次请求全文
    expect(requests.length).toBeGreaterThan(1);
    expect(Math.max(...requests.map((r) => r.count))).toBeLessThanOrEqual(8);
  });

  it("returns empty parser for empty document", async () => {
    const paged = await createPagedChunkedParser({
      totalLines: 0,
      docFingerprint: "empty:0",
      fetchLines: async () => {
        throw new Error("should not fetch");
      },
    });
    expect(paged.initialBlocks).toEqual([]);
    const next = await paged.parseNextChunk(0);
    expect(next.done).toBe(true);
    expect(next.blocks).toEqual([]);
  });

  it("serializes concurrent parseNextChunk calls", async () => {
    const lines = Array.from({ length: 12 }, (_, i) => `line ${i}`);
    let active = 0;
    let maxActive = 0;
    const paged = await createPagedChunkedParser({
      totalLines: lines.length,
      docFingerprint: "queue:12",
      initialLines: 2,
      chunkSize: 2,
      fetchLines: async (start, count) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 1));
        active -= 1;
        return lines.slice(start, start + count);
      },
    });
    const [a, b] = await Promise.all([
      paged.parseNextChunk(paged.initialBlocks.length),
      paged.parseNextChunk(1),
    ]);
    expect(maxActive).toBe(1);
    expect(a.blocks.length + b.blocks.length).toBeGreaterThan(0);
  });
});
