import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { invoke } from "@tauri-apps/api/core";
import { useIpcActions } from "@/hooks/useIpcActions";

const invokeMock = vi.mocked(invoke);

describe("useIpcActions — command/argument contract", () => {
  beforeEach(() => {
    invokeMock.mockClear();
    invokeMock.mockResolvedValue(null);
  });

  it("openInNewWindow sends filePath + workspacePath", async () => {
    const { result } = renderHook(() => useIpcActions());
    await result.current.openInNewWindow("/docs/a.md", null);
    expect(invokeMock).toHaveBeenCalledWith("new_window", {
      filePath: "/docs/a.md",
      workspacePath: null,
    });
  });

  it("revealInExplorer sends filePath only", async () => {
    const { result } = renderHook(() => useIpcActions());
    await result.current.revealInExplorer("/docs/a.md");
    expect(invokeMock).toHaveBeenCalledWith("reveal_in_explorer", {
      filePath: "/docs/a.md",
    });
  });

  it("clearRecentFiles sends no arguments", async () => {
    const { result } = renderHook(() => useIpcActions());
    await result.current.clearRecentFiles();
    expect(invokeMock).toHaveBeenCalledWith("clear_recent_files");
  });

  it("removeRecentFile sends filePath, not path", async () => {
    const { result } = renderHook(() => useIpcActions());
    await result.current.removeRecentFile("/docs/a.md");
    expect(invokeMock).toHaveBeenCalledWith("delete_recent_file", {
      filePath: "/docs/a.md",
    });
  });

  it("writeTextFile sends path + content", async () => {
    const { result } = renderHook(() => useIpcActions());
    await result.current.writeTextFile("/docs/a.svg", "<svg/>");
    expect(invokeMock).toHaveBeenCalledWith("write_file", {
      path: "/docs/a.svg",
      content: "<svg/>",
    });
  });

  it("writeBinaryFile maps base64Data to the Rust base64_data field", async () => {
    const { result } = renderHook(() => useIpcActions());
    await result.current.writeBinaryFile("/docs/a.png", "YWJj");
    expect(invokeMock).toHaveBeenCalledWith("write_binary_file", {
      path: "/docs/a.png",
      base64_data: "YWJj",
    });
  });

  it("returns stable callbacks across rerenders", () => {
    const { result, rerender } = renderHook(() => useIpcActions());
    const first = result.current;
    rerender();
    for (const key of Object.keys(first) as (keyof typeof first)[]) {
      expect(result.current[key]).toBe(first[key]);
    }
  });
});
