import { create } from "zustand";
import type { DocumentMeta } from "@/utils/documentClient";

export interface DocumentSession {
  path: string;
  docId: number;
  encoding: string;
  hadErrors: boolean;
  wordCount: number;
  lineCount: number;
  byteLen: number;
  version: number;
  mtime: number;
}

interface DocumentState {
  sessions: Record<string, DocumentSession>;
  setSession: (meta: DocumentMeta) => void;
  updateSessionMeta: (meta: DocumentMeta) => void;
  removeSession: (path: string) => void;
}

function toSession(meta: DocumentMeta): DocumentSession {
  return {
    path: meta.path,
    docId: meta.doc_id,
    encoding: meta.encoding,
    hadErrors: meta.had_errors,
    wordCount: meta.word_count,
    lineCount: meta.line_count,
    byteLen: meta.byte_len,
    version: meta.version,
    mtime: meta.mtime,
  };
}

/**
 * Rust 文档会话的前端索引（不持久化）：docId 只在当前进程生命周期内有效。
 * 文本本体常驻 Rust 侧，这里只保存元数据与版本号。
 */
export const useDocumentStore = create<DocumentState>((set) => ({
  sessions: {},

  setSession: (meta) => {
    set((state) => ({
      sessions: { ...state.sessions, [meta.path]: toSession(meta) },
    }));
  },

  updateSessionMeta: (meta) => {
    set((state) => ({
      sessions: { ...state.sessions, [meta.path]: toSession(meta) },
    }));
  },

  removeSession: (path) => {
    set((state) => {
      if (!(path in state.sessions)) return state;
      const next = { ...state.sessions };
      delete next[path];
      return { sessions: next };
    });
  },
}));
