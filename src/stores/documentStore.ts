import { create } from "zustand";
import type { DocumentMeta } from "@/utils/documentClient";

export interface DocumentSession {
  path: string;
  /** null 表示非常驻 Tab 的会话已从 Rust 释放，激活时按需重开 */
  docId: number | null;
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
  detachSession: (path: string) => void;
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

  detachSession: (path) => {
    set((state) => {
      const current = state.sessions[path];
      if (!current || current.docId === null) return state;
      return {
        sessions: {
          ...state.sessions,
          [path]: { ...current, docId: null },
        },
      };
    });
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
