import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import {
  DOCUMENT_LINE_PAGE_LIMIT,
  fetchAllDocumentText,
  fetchDocumentLinesRange,
  searchDocumentFirstPage,
  searchDocumentForwardPage,
  searchDocumentReversePage,
  StaleDocumentError,
  type DocumentMeta,
} from "./documentClient";
import {
  closeDocumentSession,
  detachDocumentSession,
  openDocumentSession,
  registerDocumentSession,
  reloadDocumentSession,
  replaceSessionLines,
  shouldUseDocumentSession,
} from "./documentSession";
import { useDocumentStore } from "@/stores/documentStore";

const invokeMock = vi.mocked(invoke);

function meta(overrides: Partial<DocumentMeta> = {}): DocumentMeta {
  return {
    doc_id: 1,
    path: "/docs/a.md",
    encoding: "utf-8",
    had_errors: false,
    word_count: 10,
    line_count: 100,
    byte_len: 1000,
    version: 1,
    mtime: 123,
    ...overrides,
  };
}

describe("documentClient pagination", () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it("fetches line ranges across multiple ≤1000-line IPC pages", async () => {
    const calls: Array<Record<string, unknown>> = [];
    invokeMock.mockImplementation(async (_cmd, args) => {
      calls.push(args as Record<string, unknown>);
      const start = (args as { startLine: number }).startLine;
      const limit = (args as { limit: number }).limit;
      expect(limit).toBeLessThanOrEqual(DOCUMENT_LINE_PAGE_LIMIT);
      const lines = Array.from({ length: limit }, (_, i) => `line-${start + i}`);
      return {
        lines,
        start_line: start,
        next_line: start + limit,
        total_lines: 2500,
        version: 1,
      };
    });

    const lines = await fetchDocumentLinesRange(5, 100, 1500, 1);
    expect(lines).toHaveLength(1500);
    expect(lines[0]).toBe("line-100");
    expect(lines[1499]).toBe("line-1599");
    expect(calls).toEqual([
      { docId: 5, startLine: 100, limit: 1000, expectedVersion: 1 },
      { docId: 5, startLine: 1100, limit: 500, expectedVersion: 1 },
    ]);
  });

  it("continues after byte-capped partial pages", async () => {
    let pages = 0;
    invokeMock.mockImplementation(async (_cmd, args) => {
      pages += 1;
      const start = (args as { startLine: number }).startLine;
      return {
        lines: [`partial-${start}`, `partial-${start + 1}`],
        start_line: start,
        next_line: start + 2 < 6 ? start + 2 : null,
        total_lines: 6,
        version: 1,
      };
    });
    const lines = await fetchDocumentLinesRange(1, 0, 6, 1);
    expect(lines).toEqual([
      "partial-0",
      "partial-1",
      "partial-2",
      "partial-3",
      "partial-4",
      "partial-5",
    ]);
    expect(pages).toBeGreaterThan(1);
  });

  it("throws StaleDocumentError when page version mismatches", async () => {
    invokeMock.mockResolvedValueOnce({
      lines: ["a"],
      start_line: 0,
      next_line: null,
      total_lines: 1,
      version: 2,
    });
    await expect(fetchDocumentLinesRange(1, 0, 1, 1)).rejects.toBeInstanceOf(
      StaleDocumentError,
    );
  });

  it("fetches full document text joined by LF", async () => {
    invokeMock.mockResolvedValueOnce({
      lines: ["# title", "", "body"],
      start_line: 0,
      next_line: null,
      total_lines: 3,
      version: 1,
    });
    const text = await fetchAllDocumentText(9, 1);
    expect(text).toBe("# title\n\nbody");
    expect(invokeMock).toHaveBeenCalledWith("read_document_lines", {
      docId: 9,
      startLine: 0,
      limit: DOCUMENT_LINE_PAGE_LIMIT,
      expectedVersion: 1,
    });
  });

  it("returns only the first search page with total count", async () => {
    const calls: Array<Record<string, unknown>> = [];
    invokeMock.mockImplementationOnce(async (_cmd, args) => {
      calls.push(args as Record<string, unknown>);
      return {
        matches: [{ line: 0, column: 0, match_len: 3 }],
        next_cursor: 10,
        total_matches: 313340,
        version: 1,
      };
    });
    const page = await searchDocumentFirstPage(3, "foo", 1);
    expect(page.matches).toHaveLength(1);
    expect(page.total_matches).toBe(313340);
    expect(page.next_cursor).toBe(10);
    expect(calls).toEqual([
      {
        docId: 3,
        query: "foo",
        cursor: null,
        limit: DOCUMENT_LINE_PAGE_LIMIT,
        expectedVersion: 1,
      },
    ]);
  });

  it("fetches forward and reverse search pages on demand", async () => {
    const calls: Array<Record<string, unknown>> = [];
    invokeMock.mockImplementation(async (cmd, args) => {
      calls.push({ cmd, ...(args as Record<string, unknown>) });
      if (cmd === "search_document_reverse") {
        return {
          matches: [{ line: 9, column: 1, match_len: 3 }],
          next_cursor: 99,
          total_matches: null,
          version: 1,
        };
      }
      return {
        matches: [{ line: 4, column: 2, match_len: 3 }],
        next_cursor: null,
        total_matches: null,
        version: 1,
      };
    });
    const next = await searchDocumentForwardPage(3, "foo", 10, 1);
    expect(next.matches).toEqual([{ line: 4, column: 2, match_len: 3 }]);
    expect(next.total_matches).toBeNull();
    const tail = await searchDocumentReversePage(3, "foo", null, 1);
    expect(tail.matches).toEqual([{ line: 9, column: 1, match_len: 3 }]);
    expect(tail.next_cursor).toBe(99);
    expect(calls).toEqual([
      {
        cmd: "search_document",
        docId: 3,
        query: "foo",
        cursor: 10,
        limit: DOCUMENT_LINE_PAGE_LIMIT,
        expectedVersion: 1,
      },
      {
        cmd: "search_document_reverse",
        docId: 3,
        query: "foo",
        before: null,
        limit: DOCUMENT_LINE_PAGE_LIMIT,
        expectedVersion: 1,
      },
    ]);
  });

  it("throws StaleDocumentError on search page version mismatch", async () => {
    invokeMock.mockResolvedValueOnce({
      matches: [],
      next_cursor: null,
      total_matches: 0,
      version: 2,
    });
    await expect(searchDocumentFirstPage(3, "foo", 1)).rejects.toBeInstanceOf(
      StaleDocumentError,
    );
  });
});

describe("documentSession orchestration", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    useDocumentStore.setState({ sessions: {} });
    localStorage.removeItem("ergemd:document-session");
  });

  it("returns null when open_document returns invalid payload", async () => {
    invokeMock.mockResolvedValueOnce(null);
    await expect(openDocumentSession("/a.md")).resolves.toBeNull();
  });

  it("skips open_document entirely when the dev switch is off", async () => {
    localStorage.setItem("ergemd:document-session", "off");
    await expect(openDocumentSession("/a.md")).resolves.toBeNull();
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("registers session, releases previous doc on reopen, and closes on demand", async () => {
    const closed: number[] = [];
    invokeMock.mockImplementation(async (cmd, args) => {
      if (cmd === "close_document") {
        closed.push((args as { docId: number }).docId);
        return null;
      }
      return null;
    });

    registerDocumentSession(meta({ doc_id: 1, path: "/a.md" }));
    expect(useDocumentStore.getState().sessions["/a.md"]?.docId).toBe(1);
    registerDocumentSession(meta({ doc_id: 2, path: "/a.md", version: 1 }));
    expect(useDocumentStore.getState().sessions["/a.md"]?.docId).toBe(2);
    expect(closed).toEqual([1]);

    closeDocumentSession("/a.md");
    expect(useDocumentStore.getState().sessions["/a.md"]).toBeUndefined();
    expect(closed).toEqual([1, 2]);
    await Promise.resolve();
  });

  it("replaceSessionLines sends expectedVersion and updates stored meta", async () => {
    registerDocumentSession(meta({ doc_id: 7, path: "/a.md", version: 3 }));
    invokeMock.mockResolvedValueOnce(
      meta({ doc_id: 7, path: "/a.md", version: 4, word_count: 12, line_count: 101 }),
    );
    const updated = await replaceSessionLines("/a.md", 1, 2, "new text");
    expect(updated?.version).toBe(4);
    expect(invokeMock).toHaveBeenCalledWith("replace_document_lines", {
      docId: 7,
      startLine: 1,
      endLine: 2,
      replacement: "new text",
      expectedVersion: 3,
    });
    const session = useDocumentStore.getState().sessions["/a.md"];
    expect(session?.version).toBe(4);
    expect(session?.wordCount).toBe(12);
    expect(session?.lineCount).toBe(101);
  });

  it("reloadDocumentSession keeps docId, sends expectedVersion and updates meta", async () => {
    registerDocumentSession(meta({ doc_id: 8, path: "/a.md", version: 2, word_count: 1 }));
    invokeMock.mockResolvedValueOnce(
      meta({ doc_id: 8, path: "/a.md", version: 3, word_count: 9, mtime: 456 }),
    );
    const reloaded = await reloadDocumentSession("/a.md");
    expect(reloaded?.version).toBe(3);
    expect(invokeMock).toHaveBeenCalledWith("reload_document", {
      docId: 8,
      expectedVersion: 2,
    });
    const session = useDocumentStore.getState().sessions["/a.md"];
    expect(session?.docId).toBe(8);
    expect(session?.version).toBe(3);
    expect(session?.wordCount).toBe(9);
    expect(session?.mtime).toBe(456);
  });

  it("reloadDocumentSession returns null for missing or detached session", async () => {
    await expect(reloadDocumentSession("/none.md")).resolves.toBeNull();
    registerDocumentSession(meta({ doc_id: 9, path: "/detached.md" }));
    detachDocumentSession("/detached.md");
    await expect(reloadDocumentSession("/detached.md")).resolves.toBeNull();
    expect(invokeMock).not.toHaveBeenCalledWith(
      "reload_document",
      expect.anything(),
    );
  });

  it("returns null from replaceSessionLines when no session exists", async () => {
    await expect(replaceSessionLines("/missing.md", 0, 0, "x")).resolves.toBeNull();
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("detaches non-resident sessions while preserving metadata for reopen", async () => {
    const closed: number[] = [];
    invokeMock.mockImplementation(async (cmd, args) => {
      if (cmd === "close_document") {
        closed.push((args as { docId: number }).docId);
      }
      return null;
    });
    registerDocumentSession(meta({ doc_id: 11, path: "/large.md", version: 4 }));
    detachDocumentSession("/large.md");
    const detached = useDocumentStore.getState().sessions["/large.md"];
    expect(detached?.docId).toBeNull();
    expect(detached?.version).toBe(4);
    expect(detached?.wordCount).toBe(10);
    expect(closed).toEqual([11]);

    // 已释放的会话不可编辑，避免旧 content 路径误写整篇空内容
    await expect(replaceSessionLines("/large.md", 0, 0, "x")).rejects.toThrow(
      "not loaded",
    );
    // 重复 detach / close 不重复释放
    detachDocumentSession("/large.md");
    closeDocumentSession("/large.md");
    expect(closed).toEqual([11]);
    expect(useDocumentStore.getState().sessions["/large.md"]).toBeUndefined();
  });

  it("respects the dev feature switch and line threshold", () => {
    expect(shouldUseDocumentSession(15000)).toBe(true);
    expect(shouldUseDocumentSession(100)).toBe(false);
    localStorage.setItem("ergemd:document-session", "off");
    expect(shouldUseDocumentSession(100000)).toBe(false);
  });
});
