import { useDocumentStore } from "@/stores/documentStore";
import { useFileStore } from "@/stores/fileStore";
import { useReaderStore } from "@/stores/readerStore";
import { countLines } from "./autoConfig";

/**
 * 整篇导出会把全部 blocks 渲染进 DOM（HTML/PDF 走 DOM 快照，DOCX 需全文）。
 * 实测 1MB / 2.8 万行文档导出峰值约 818MB，5MB / 14 万行峰值约 2.77GB，
 * 且随文档规模近似线性增长；15,000 行与虚拟化会话阈值对齐，超过即阻止整篇导出。
 */
export const FULL_EXPORT_LINE_LIMIT = 15_000;

export function isFullExportTooLarge(lineCount: number): boolean {
  return lineCount >= FULL_EXPORT_LINE_LIMIT;
}

export function getCurrentDocumentLineCount(): number {
  const { currentFilePath, currentContent } = useFileStore.getState();
  if (currentFilePath) {
    const session = useDocumentStore.getState().sessions[currentFilePath];
    if (session && session.lineCount > 0) return session.lineCount;
  }
  return countLines(currentContent);
}

/**
 * 导出前容量护栏：超限时给出明确 Toast 并返回 false，调用方直接中止，
 * 不进入 DOM 全量渲染或全文拉取，避免数 GB 内存峰值。
 */
export function guardFullExportSize(
  lineCount: number = getCurrentDocumentLineCount(),
): boolean {
  if (!isFullExportTooLarge(lineCount)) return true;
  useReaderStore.getState().addToast({
    type: "error",
    message: `文档过大（${lineCount.toLocaleString()} 行），为避免导出内存占用过高已取消；请拆分文档后再导出。`,
    duration: 6000,
  });
  return false;
}
