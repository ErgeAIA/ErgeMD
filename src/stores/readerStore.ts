import { create } from "zustand";
import type { ToastMessage } from "../types";

export interface LineScrollTarget {
  blockIndex: number;
  startLine: number;
  endLine: number;
}

export type ScrollToLineFn = (
  line: number,
  signal?: AbortSignal,
) => Promise<LineScrollTarget | null>;

// ===== readerStore 状态接口 =====
interface ReaderState {
  // 搜索状态
  searchQuery: string;
  searchResultCount: number;
  currentSearchIndex: number;
  isSearchOpen: boolean;
  /** 按文件路径注册：多 Tab 常驻时避免互相覆盖 */
  scrollToBlockIndexByPath: Record<string, (index: number) => void>;
  /** 分页文档模式：按源码行号惰性解析并滚动到对应块 */
  scrollToLineByPath: Record<string, ScrollToLineFn>;
  /** 分页文档导出：全量分页解析所有 blocks 并渲染完成 */
  pagedExportPreparers: Record<string, () => Promise<void>>;

  // Toast 通知
  toasts: ToastMessage[];

  // 图片预览
  previewImage: string | null;

  // 文件变更提示
  fileChanged: string | null;

  // 导出模式：HTML 导出时置 true，强制渲染全部 block 并跳过 IntersectionObserver 懒渲染
  exportMode: boolean;

  // QuickEdit 触发信号（右键菜单"编辑此段落"使用）
  quickEditSignal: number;
  // 右键菜单触发的编辑目标元素
  contextMenuEditTarget: HTMLElement | null;

  // QuickEdit 状态
  isQuickEditing: boolean;
  quickEditElement: HTMLElement | null;
  quickEditOriginalText: string;
  quickEditText: string;

  // ===== Actions =====
  setSearchQuery: (query: string) => void;
  setSearchResultCount: (count: number) => void;
  setCurrentSearchIndex: (index: number) => void;
  clearSearch: () => void;
  openSearch: () => void;
  closeSearch: () => void;
  nextMatch: () => void;
  prevMatch: () => void;
  setScrollToBlockIndex: (
    filePath: string,
    fn: ((index: number) => void) | null,
  ) => void;
  setScrollToLine: (filePath: string, fn: ScrollToLineFn | null) => void;
  setPagedExportPreparer: (
    filePath: string,
    fn: (() => Promise<void>) | null,
  ) => void;
  addToast: (toast: Omit<ToastMessage, "id">) => void;
  removeToast: (id: string) => void;
  setPreviewImage: (url: string | null) => void;
  setFileChanged: (path: string | null) => void;
  setExportMode: (value: boolean) => void;
  triggerQuickEdit: () => void;
  setContextMenuEditTarget: (el: HTMLElement | null) => void;
  quickEditLineRange: { startLine: number; endLine: number } | null;
  startQuickEdit: (
    element: HTMLElement,
    originalText: string,
    lineRange?: { startLine: number; endLine: number },
  ) => void;
  updateQuickEditText: (text: string) => void;
  cancelQuickEdit: () => void;
  finishQuickEdit: () => void;
}

// Toast 定时器管理
const toastTimers = new Map<string, number>();

export const useReaderStore = create<ReaderState>((set, get) => ({
  searchQuery: "",
  searchResultCount: 0,
  currentSearchIndex: -1,
  isSearchOpen: false,
  scrollToBlockIndexByPath: {},
  scrollToLineByPath: {},
  pagedExportPreparers: {},
  toasts: [],
  previewImage: null,
  fileChanged: null,
  exportMode: false,
  quickEditSignal: 0,
  contextMenuEditTarget: null,
  isQuickEditing: false,
  quickEditElement: null,
  quickEditOriginalText: "",
  quickEditText: "",
  quickEditLineRange: null,

  setSearchQuery: (query) => {
    set({ searchQuery: query, searchResultCount: 0, currentSearchIndex: -1 });
  },

  setSearchResultCount: (count) => {
    const nextCount = Math.max(0, count);
    set({
      searchResultCount: nextCount,
      currentSearchIndex: nextCount > 0 ? 0 : -1,
    });
  },

  setCurrentSearchIndex: (index) => {
    set({ currentSearchIndex: index });
  },

  clearSearch: () => {
    set({
      searchQuery: "",
      searchResultCount: 0,
      currentSearchIndex: -1,
      isSearchOpen: false,
    });
  },

  openSearch: () => {
    set({
      isSearchOpen: true,
      searchQuery: "",
      searchResultCount: 0,
      currentSearchIndex: -1,
    });
  },

  closeSearch: () => {
    // 复用 clearSearch 逻辑，避免重复代码
    get().clearSearch();
  },

  nextMatch: () => {
    const { searchResultCount, currentSearchIndex } = get();
    if (searchResultCount === 0) return;
    const next =
      currentSearchIndex >= searchResultCount - 1
        ? 0
        : currentSearchIndex + 1;
    set({ currentSearchIndex: next });
  },

  prevMatch: () => {
    const { searchResultCount, currentSearchIndex } = get();
    if (searchResultCount === 0) return;
    const prev =
      currentSearchIndex <= 0
        ? searchResultCount - 1
        : currentSearchIndex - 1;
    set({ currentSearchIndex: prev });
  },

  setScrollToBlockIndex: (filePath, fn) => {
    set((state) => {
      const next = { ...state.scrollToBlockIndexByPath };
      if (fn) next[filePath] = fn;
      else delete next[filePath];
      return { scrollToBlockIndexByPath: next };
    });
  },

  setScrollToLine: (filePath, fn) => {
    set((state) => {
      const next = { ...state.scrollToLineByPath };
      if (fn) next[filePath] = fn;
      else delete next[filePath];
      return { scrollToLineByPath: next };
    });
  },

  setPagedExportPreparer: (filePath, fn) => {
    set((state) => {
      const next = { ...state.pagedExportPreparers };
      if (fn) next[filePath] = fn;
      else delete next[filePath];
      return { pagedExportPreparers: next };
    });
  },

  addToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newToast: ToastMessage = { ...toast, id };
    set((state) => ({ toasts: [...state.toasts, newToast] }));

    // 自动移除
    const duration = toast.duration ?? 3000;
    if (duration > 0) {
      const timer = window.setTimeout(() => {
        toastTimers.delete(id);
        get().removeToast(id);
      }, duration);
      toastTimers.set(id, timer);
    }
  },

  removeToast: (id) => {
    // 清除定时器（如果尚未触发）
    const timer = toastTimers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      toastTimers.delete(id);
    }
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },

  setPreviewImage: (url) => {
    set({ previewImage: url });
  },

  setFileChanged: (path) => {
    set({ fileChanged: path });
  },

  setExportMode: (value) => {
    set({ exportMode: value });
  },

  triggerQuickEdit: () => {
    set({ quickEditSignal: Date.now() });
  },

  setContextMenuEditTarget: (el) => {
    set({ contextMenuEditTarget: el });
  },

  startQuickEdit: (element, originalText, lineRange) => {
    set({
      isQuickEditing: true,
      quickEditElement: element,
      quickEditOriginalText: originalText,
      quickEditText: originalText,
      quickEditLineRange: lineRange ?? null,
    });
  },

  updateQuickEditText: (text) => {
    set({ quickEditText: text });
  },

  cancelQuickEdit: () => {
    set({
      isQuickEditing: false,
      quickEditElement: null,
      quickEditOriginalText: "",
      quickEditText: "",
      quickEditLineRange: null,
      contextMenuEditTarget: null,
    });
  },

  finishQuickEdit: () => {
    set({
      isQuickEditing: false,
      quickEditElement: null,
      quickEditOriginalText: "",
      quickEditText: "",
      quickEditLineRange: null,
      contextMenuEditTarget: null,
    });
  },
}));
