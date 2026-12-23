import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { useDocumentStore, type DocumentSession } from "@/stores/documentStore";
import { useFileStore } from "@/stores/fileStore";
import { useReaderStore } from "@/stores/readerStore";
import {
  FULL_EXPORT_LINE_LIMIT,
  getCurrentDocumentLineCount,
  guardFullExportSize,
  isFullExportTooLarge,
} from "./exportLimits";

const makeSession = (overrides: Partial<DocumentSession> = {}): DocumentSession => ({
  path: "/tmp/big.md",
  docId: 1,
  encoding: "utf-8",
  hadErrors: false,
  wordCount: 0,
  lineCount: 20000,
  byteLen: 0,
  version: 1,
  mtime: 0,
  ...overrides,
});

describe("exportLimits", () => {
  let originalAddToast: ReturnType<typeof useReaderStore.getState>["addToast"];
  let addToastSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    originalAddToast = useReaderStore.getState().addToast;
    addToastSpy = vi.fn();
    useReaderStore.setState({
      addToast: addToastSpy as unknown as typeof originalAddToast,
    });
    useFileStore.setState({ currentFilePath: "", currentContent: "" });
    useDocumentStore.setState({ sessions: {} });
  });

  afterEach(() => {
    useReaderStore.setState({ addToast: originalAddToast });
    useFileStore.setState({ currentFilePath: "", currentContent: "" });
    useDocumentStore.setState({ sessions: {} });
  });

  it("uses 15,000 lines as the full export limit", () => {
    expect(FULL_EXPORT_LINE_LIMIT).toBe(15000);
    expect(isFullExportTooLarge(14999)).toBe(false);
    expect(isFullExportTooLarge(15000)).toBe(true);
  });

  it("counts lines from current content and allows below-limit export", () => {
    useFileStore.setState({ currentContent: "a\n".repeat(14998) });
    expect(getCurrentDocumentLineCount()).toBe(14999);
    expect(guardFullExportSize()).toBe(true);
    expect(addToastSpy).not.toHaveBeenCalled();
  });

  it("blocks oversized content and explains how to proceed", () => {
    useFileStore.setState({ currentContent: "a\n".repeat(14999) });
    expect(getCurrentDocumentLineCount()).toBe(15000);
    expect(guardFullExportSize()).toBe(false);
    expect(addToastSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        message: expect.stringContaining("文档过大"),
      }),
    );
    expect(addToastSpy.mock.calls[0][0].message).toContain("拆分文档");
  });

  it("prefers Rust document session line count for paged documents", () => {
    useFileStore.setState({
      currentFilePath: "/tmp/big.md",
      currentContent: "",
    });
    useDocumentStore.setState({
      sessions: { "/tmp/big.md": makeSession({ lineCount: 20000 }) },
    });
    expect(getCurrentDocumentLineCount()).toBe(20000);
    expect(guardFullExportSize()).toBe(false);
    expect(addToastSpy).toHaveBeenCalledTimes(1);
  });
});
