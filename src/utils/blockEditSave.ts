import { invoke } from "@tauri-apps/api/core";
import { useDocumentStore } from "@/stores/documentStore";
import { useFileStore } from "@/stores/fileStore";
import { replaceSessionLines } from "@/utils/documentSession";
import { replaceLinesByRange } from "@/utils/quickEditLines";

export type BlockEditSaveResult =
  | "saved"
  | "unchanged"
  | "missing"
  | "noMatch"
  | "failed";

interface SaveEditedBlockParams {
  raw: string;
  newRaw: string;
  startLine?: number;
  endLine?: number;
}

/**
 * 将某个内容块的原始 Markdown 替换写回文件。
 * 大文档会话模式走 Rust 按行替换，普通模式更新整篇内容并刷新阅读区。
 */
export async function saveEditedBlockRaw({
  raw,
  newRaw,
  startLine,
  endLine,
}: SaveEditedBlockParams): Promise<BlockEditSaveResult> {
  const { currentFilePath, currentContent, updateContent } =
    useFileStore.getState();

  if (!currentFilePath) return "missing";
  if (!raw || !newRaw) return "noMatch";
  if (raw === newRaw) return "unchanged";

  try {
    const session = useDocumentStore.getState().sessions[currentFilePath];
    if (session) {
      if (typeof startLine !== "number" || typeof endLine !== "number") {
        return "noMatch";
      }
      const meta = await replaceSessionLines(
        currentFilePath,
        startLine,
        endLine,
        newRaw,
      );
      return meta ? "saved" : "failed";
    }

    let newContent: string;
    if (typeof startLine === "number" && typeof endLine === "number") {
      const result = replaceLinesByRange(
        currentContent,
        { startLine, endLine },
        newRaw,
      );
      newContent =
        result === currentContent
          ? currentContent.replace(raw, newRaw)
          : result;
    } else {
      newContent = currentContent.replace(raw, newRaw);
    }

    if (newContent === currentContent) return "noMatch";

    await invoke("write_file", {
      path: currentFilePath,
      content: newContent,
    });

    updateContent(newContent);
    return "saved";
  } catch (error) {
    console.error("Save block edit failed:", error);
    return "failed";
  }
}
