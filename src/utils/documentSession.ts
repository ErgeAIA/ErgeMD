import { useDocumentStore } from "@/stores/documentStore";
import { PresetConfigs } from "@/config/readerConfig";
import {
  closeDocument,
  openDocument,
  reloadDocument,
  replaceDocumentLines,
  type DocumentMeta,
} from "./documentClient";

/**
 * 大文档走 Rust 文档会话的最小行数：取最高性能档的虚拟阈值（15000），
 * 保证在任何性能档位下虚拟视图都会启用，且小文档继续走原有快路径。
 */
export const DOCUMENT_SESSION_MIN_LINES =
  PresetConfigs.high.performance.virtualThreshold;

const FEATURE_FLAG_KEY = "ergemd:document-session";

/**
 * 开发/排障开关：localStorage["ergemd:document-session"] = "off" 可强制回退旧读取路径，
 * 用于本地 A/B 对比；不是用户设置项。
 */
export function isDocumentSessionDisabled(): boolean {
  try {
    return localStorage.getItem(FEATURE_FLAG_KEY) === "off";
  } catch {
    return false;
  }
}

export function shouldUseDocumentSession(lineCount: number): boolean {
  return !isDocumentSessionDisabled() && lineCount >= DOCUMENT_SESSION_MIN_LINES;
}

export async function openDocumentSession(
  path: string,
): Promise<DocumentMeta | null> {
  if (isDocumentSessionDisabled()) return null;
  try {
    const meta = await openDocument(path);
    if (
      !meta ||
      typeof meta.doc_id !== "number" ||
      typeof meta.line_count !== "number"
    ) {
      return null;
    }
    return meta;
  } catch {
    return null;
  }
}

/** 注册新的文档会话；同一路径的旧会话会被释放。 */
export function registerDocumentSession(meta: DocumentMeta): void {
  const store = useDocumentStore.getState();
  const prev = store.sessions[meta.path];
  if (prev && prev.docId !== null && prev.docId !== meta.doc_id) {
    void closeDocument(prev.docId).catch(() => {});
  }
  store.setSession(meta);
}

/** 非常驻 Tab：释放 Rust 侧文档但保留元数据，激活时再按需重开 */
export function detachDocumentSession(path: string): void {
  const store = useDocumentStore.getState();
  const session = store.sessions[path];
  if (!session || session.docId === null) return;
  store.detachSession(path);
  void closeDocument(session.docId).catch(() => {});
}

/**
 * 外部文件改动后重载当前会话（保持 docId、版本递增）。
 * 无会话或会话处于 detached 时返回 null，由调用方走旧读取路径。
 */
export async function reloadDocumentSession(
  path: string,
): Promise<DocumentMeta | null> {
  const store = useDocumentStore.getState();
  const session = store.sessions[path];
  if (!session || session.docId === null) return null;
  const meta = await reloadDocument(session.docId, session.version);
  store.updateSessionMeta(meta);
  return meta;
}

export function closeDocumentSession(path: string): void {
  const store = useDocumentStore.getState();
  const session = store.sessions[path];
  if (!session) return;
  store.removeSession(path);
  if (session.docId !== null) {
    void closeDocument(session.docId).catch(() => {});
  }
}

/**
 * 对当前文档会话按行范围替换并写盘，返回更新后的元数据。
 * 无会话时返回 null，调用方走旧 content 路径。
 */
export async function replaceSessionLines(
  path: string,
  startLine: number,
  endLine: number,
  replacement: string,
): Promise<DocumentMeta | null> {
  const store = useDocumentStore.getState();
  const session = store.sessions[path];
  if (!session) return null;
  if (session.docId === null) {
    throw new Error("Document session is not loaded");
  }
  const meta = await replaceDocumentLines(
    session.docId,
    startLine,
    endLine,
    replacement,
    session.version,
  );
  store.updateSessionMeta(meta);
  return meta;
}
