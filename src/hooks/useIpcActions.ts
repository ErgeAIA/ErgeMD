import { invoke } from "@tauri-apps/api/core";
import { useCallback } from "react";

/**
 * Thin IPC boundary for components.
 *
 * Components must not call `invoke` directly (page → hook → invoke). This hook
 * only wraps the transport: no store writes, no toasts, no state flow. Each
 * caller keeps its own optimistic updates, error handling and feedback, so
 * migrating a call site here is behavior-preserving.
 */
export function useIpcActions() {
  const openInNewWindow = useCallback(
    (filePath: string | null, workspacePath: string | null = null) =>
      invoke("new_window", { filePath, workspacePath }),
    [],
  );

  const revealInExplorer = useCallback(
    (filePath: string) => invoke("reveal_in_explorer", { filePath }),
    [],
  );

  const clearRecentFiles = useCallback(
    () => invoke("clear_recent_files"),
    [],
  );

  const removeRecentFile = useCallback(
    (filePath: string) => invoke("delete_recent_file", { filePath }),
    [],
  );

  const writeTextFile = useCallback(
    (path: string, content: string) => invoke("write_file", { path, content }),
    [],
  );

  const writeBinaryFile = useCallback(
    (path: string, base64Data: string) =>
      invoke("write_binary_file", { path, base64_data: base64Data }),
    [],
  );

  return {
    openInNewWindow,
    revealInExplorer,
    clearRecentFiles,
    removeRecentFile,
    writeTextFile,
    writeBinaryFile,
  };
}
