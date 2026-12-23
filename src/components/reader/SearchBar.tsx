import { useInteractionConfig } from "@/hooks/useActiveConfig";
import { useFileStore } from "@/stores/fileStore";
import { useReaderStore } from "@/stores/readerStore";
import { useDocumentStore } from "@/stores/documentStore";
import { queryActiveMarkdownBody } from "@/utils/domUtils";
import { parseMarkdownBlocks } from "@/utils/markdownBlocks";
import {
  isStaleDocumentError,
  searchDocumentFirstPage,
  searchDocumentForwardPage,
  searchDocumentReversePage,
  type DocumentSearchHit,
} from "@/utils/documentClient";
import React, { memo, useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

interface PagedSearchState {
  query: string;
  docId: number;
  version: number;
  total: number;
  /** 从头开始的连续已加载命中 */
  forwardHits: DocumentSearchHit[];
  forwardCursor: number | null;
  /** 从尾部向前按需加载的连续命中后缀 */
  tailHits: DocumentSearchHit[];
  tailCursor: number | null;
  tailLoaded: boolean;
  /** 串行化翻页请求，避免快速切换命中时并发请求同一游标 */
  queue: Promise<void>;
}

function findLoadedPagedHit(
  state: PagedSearchState,
  index: number,
): DocumentSearchHit | null {
  if (index >= 0 && index < state.forwardHits.length) {
    return state.forwardHits[index];
  }
  const tailStart = state.total - state.tailHits.length;
  if (state.tailHits.length > 0 && index >= tailStart && index < state.total) {
    return state.tailHits[index - tailStart];
  }
  return null;
}

/**
 * 文内搜索栏 — 固定在视口顶部居中。
 * 搜索 .markdown-body 内的文本节点，高亮匹配项。
 * Enter/Shift+Enter 切换匹配，Escape 关闭。
 *
 * 适配本地 readerStore 接口：
 * - searchQuery / searchResultCount / currentSearchIndex
 * - setSearchQuery / setSearchResultCount / setCurrentSearchIndex
 * - openSearch / closeSearch / nextMatch / prevMatch
 */
const SearchBar: React.FC = memo(() => {
  const { t } = useTranslation();
  const interactionConfig = useInteractionConfig();
  const searchQuery = useReaderStore((s) => s.searchQuery);
  const searchResultCount = useReaderStore((s) => s.searchResultCount);
  const currentSearchIndex = useReaderStore((s) => s.currentSearchIndex);
  const isSearchOpen = useReaderStore((s) => s.isSearchOpen);
  const setSearchQuery = useReaderStore((s) => s.setSearchQuery);
  const setSearchResultCount = useReaderStore((s) => s.setSearchResultCount);
  const setCurrentSearchIndex = useReaderStore((s) => s.setCurrentSearchIndex);
  const closeSearch = useReaderStore((s) => s.closeSearch);
  const nextMatch = useReaderStore((s) => s.nextMatch);
  const prevMatch = useReaderStore((s) => s.prevMatch);
  const currentContent = useFileStore((s) => s.currentContent);
  const currentFilePath = useFileStore((s) => s.currentFilePath);
  const scrollToBlockIndex = useReaderStore((s) =>
    currentFilePath ? s.scrollToBlockIndexByPath[currentFilePath] : undefined,
  );
  const scrollToLine = useReaderStore((s) =>
    currentFilePath ? s.scrollToLineByPath[currentFilePath] : undefined,
  );
  const pagedVersion = useDocumentStore((s) =>
    currentFilePath ? s.sessions[currentFilePath]?.version : undefined,
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const highlightSpansRef = useRef<HTMLSpanElement[]>([]);
  /** 虚拟滚动模式：按解析块记录命中位置（块索引 + 块内第几次命中） */
  const blockMatchesRef = useRef<{ blockIndex: number; occurrence: number }[]>(
    [],
  );
  /** 文档会话（分页）模式：首页命中 + 总数，其余页按需懒加载 */
  const pagedSearchRef = useRef<PagedSearchState | null>(null);
  const searchRequestRef = useRef(0);
  const activeQueryRef = useRef("");
  /** 取消尚未完成的深行跳转解析，避免过期搜索继续占用主线程 */
  const scrollAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      scrollAbortRef.current?.abort();
      scrollAbortRef.current = null;
    };
  }, []);

  // 打开时自动聚焦
  useEffect(() => {
    if (isSearchOpen && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isSearchOpen]);

  // 获取 .markdown-body 的最近可滚动祖先
  const getScrollContainer = useCallback((): HTMLElement | null => {
    const markdownBody = queryActiveMarkdownBody();
    if (!markdownBody) return null;
    // 向上查找 overflowY: auto 或 scroll 的祖先
    let el: HTMLElement | null = markdownBody.parentElement;
    while (el) {
      const style = window.getComputedStyle(el);
      if (
        style.overflowY === "auto" ||
        style.overflowY === "scroll" ||
        style.overflow === "auto" ||
        style.overflow === "scroll"
      ) {
        return el;
      }
      el = el.parentElement;
    }
    return null;
  }, []);

  // 清除搜索高亮
  const clearHighlights = useCallback(() => {
    const container = queryActiveMarkdownBody();
    if (!container) return;

    const highlights = container.querySelectorAll(".search-highlight");
    highlights.forEach((highlight) => {
      const parent = highlight.parentNode;
      if (parent) {
        parent.replaceChild(
          document.createTextNode(highlight.textContent || ""),
          highlight,
        );
        parent.normalize(); // 合并相邻文本节点
      }
    });

    highlightSpansRef.current = [];
  }, []);

  // 跳转到指定匹配（使用 container.scrollTo，不用 scrollIntoView）
  const scrollToMatch = useCallback(
    (index: number, spans?: HTMLSpanElement[]) => {
      const items = spans || highlightSpansRef.current;
      if (index < 0 || index >= items.length) return;

      const scrollContainer = getScrollContainer();
      if (!scrollContainer) return;

      const targetSpan = items[index];
      const containerRect = scrollContainer.getBoundingClientRect();
      const targetRect = targetSpan.getBoundingClientRect();
      const offset =
        targetRect.top - containerRect.top + scrollContainer.scrollTop;
      scrollContainer.scrollTo({
        top: offset - scrollContainer.clientHeight / 2 + targetRect.height / 2,
        behavior: "smooth",
      });

      // 更新高亮样式：当前匹配更亮
      items.forEach((span, i) => {
        span.style.background =
          i === index
            ? "var(--search-highlight-active, rgba(255,255,0,0.5))"
            : "var(--search-highlight, rgba(255,255,0,0.25))";
      });
    },
    [getScrollContainer],
  );

  /** 在指定容器内高亮 query，返回按出现顺序的 span 列表 */
  const highlightWithin = useCallback((root: HTMLElement, query: string) => {
    const spans: HTMLSpanElement[] = [];
    const lowerQuery = query.toLowerCase();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const textNodes: Text[] = [];

    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (!(node.textContent || "").toLowerCase().includes(lowerQuery)) continue;
      textNodes.push(node);
    }

    for (const node of textNodes) {
      const text = node.textContent || "";
      const lower = text.toLowerCase();
      let from = 0;
      const fragment = document.createDocumentFragment();

      while (true) {
        const idx = lower.indexOf(lowerQuery, from);
        if (idx === -1) break;
        if (idx > from) {
          fragment.appendChild(document.createTextNode(text.slice(from, idx)));
        }
        const span = document.createElement("span");
        span.textContent = text.slice(idx, idx + query.length);
        span.className = "search-highlight";
        span.style.background = "var(--search-highlight, rgba(255,255,0,0.25))";
        span.style.color = "inherit";
        span.style.borderRadius = "2px";
        span.style.padding = "0 1px";
        fragment.appendChild(span);
        spans.push(span);
        from = idx + query.length;
      }

      if (from < text.length) {
        fragment.appendChild(document.createTextNode(text.slice(from)));
      }
      node.parentNode?.replaceChild(fragment, node);
    }

    return spans;
  }, []);

  /**
   * 虚拟滚动模式下跳转到第 index 个命中：先让虚拟列表滚到目标块，
   * 等块挂载后再就地高亮并居中。
   */
  const gotoBlockMatch = useCallback(
    (index: number) => {
      const match = blockMatchesRef.current[index];
      const query = activeQueryRef.current;
      if (!match || !query || !scrollToBlockIndex) return;

      clearHighlights();
      scrollToBlockIndex(match.blockIndex);

      const attempt = (retries: number) => {
        const blockEl = document.querySelector<HTMLElement>(
          `[data-index="${match.blockIndex}"]`,
        );
        if (!blockEl) {
          if (retries > 0) setTimeout(() => attempt(retries - 1), 120);
          return;
        }

        const spans = highlightWithin(blockEl, query);
        highlightSpansRef.current = spans;
        const target = spans[match.occurrence] ?? spans[0];
        spans.forEach((span) => {
          span.style.background =
            span === target
              ? "var(--search-highlight-active, rgba(255,255,0,0.5))"
              : "var(--search-highlight, rgba(255,255,0,0.25))";
        });

        const scrollContainer = getScrollContainer();
        if (!target || !scrollContainer) return;
        const containerRect = scrollContainer.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const offset =
          targetRect.top - containerRect.top + scrollContainer.scrollTop;
        scrollContainer.scrollTo({
          top: offset - scrollContainer.clientHeight / 2 + targetRect.height / 2,
          behavior: "smooth",
        });
      };

      setTimeout(() => attempt(3), 150);
    },
    [clearHighlights, getScrollContainer, highlightWithin, scrollToBlockIndex],
  );

  /** 确保分页搜索的第 index 个命中已加载（首页已含前 1000 条，其余按需取页）。 */
  const ensurePagedHit = useCallback(
    async (index: number): Promise<DocumentSearchHit | null> => {
      const state = pagedSearchRef.current;
      const requestId = searchRequestRef.current;
      if (!state || index < 0 || index >= state.total) return null;
      const isCurrent = () =>
        pagedSearchRef.current === state &&
        searchRequestRef.current === requestId;
      let hit = findLoadedPagedHit(state, index);
      while (!hit) {
        if (!isCurrent()) return null;
        const tailStart = state.total - state.tailHits.length;
        const canForward =
          state.forwardCursor !== null && index >= state.forwardHits.length;
        const canReverse =
          index < tailStart &&
          (state.tailLoaded ? state.tailCursor !== null : true);
        let direction: "forward" | "reverse" | null = null;
        if (!state.tailLoaded && index === state.total - 1) {
          direction = "reverse";
        } else if (canForward && canReverse) {
          const forwardDistance = index - state.forwardHits.length;
          const reverseDistance = tailStart - 1 - index;
          direction =
            forwardDistance <= reverseDistance ? "forward" : "reverse";
        } else if (canForward) {
          direction = "forward";
        } else if (canReverse) {
          direction = "reverse";
        }
        if (!direction) return null;

        const run = state.queue.then(async () => {
          if (!isCurrent()) return;
          if (findLoadedPagedHit(state, index)) return;
          if (direction === "forward") {
            const cursor = state.forwardCursor;
            if (cursor === null) return;
            const page = await searchDocumentForwardPage(
              state.docId,
              state.query,
              cursor,
              state.version,
            );
            if (!isCurrent()) return;
            state.forwardHits = [...state.forwardHits, ...page.matches];
            state.forwardCursor = page.next_cursor;
          } else {
            const page = await searchDocumentReversePage(
              state.docId,
              state.query,
              state.tailLoaded ? state.tailCursor : null,
              state.version,
            );
            if (!isCurrent()) return;
            state.tailHits = [...page.matches, ...state.tailHits];
            state.tailCursor = page.next_cursor;
            state.tailLoaded = true;
          }
        });
        state.queue = run.catch(() => {});
        try {
          await run;
        } catch (err) {
          if (!isStaleDocumentError(err)) {
            console.error("Document search paging failed:", err);
          }
          return null;
        }
        if (!isCurrent()) return null;
        hit = findLoadedPagedHit(state, index);
      }
      return hit;
    },
    [],
  );

  /** 文档会话（分页）模式跳转：按行号惰性解析到目标块，再就地高亮 */
  const gotoPagedMatch = useCallback(
    (index: number) => {
      const state = pagedSearchRef.current;
      const query = activeQueryRef.current;
      if (!state || !query || !scrollToLine) return;
      clearHighlights();
      const requestId = searchRequestRef.current;
      scrollAbortRef.current?.abort();
      const controller = new AbortController();
      scrollAbortRef.current = controller;
      const signal = controller.signal;
      void (async () => {
        const hit = await ensurePagedHit(index);
        if (
          !hit ||
          signal.aborted ||
          requestId !== searchRequestRef.current
        ) {
          return;
        }
        if (pagedSearchRef.current !== state) return;
        const target = await scrollToLine(hit.line, signal);
        if (
          !target ||
          signal.aborted ||
          requestId !== searchRequestRef.current ||
          pagedSearchRef.current !== state
        ) {
          return;
        }
        let occurrence = 0;
        const countsBefore = (globalIndex: number, h: DocumentSearchHit) =>
          globalIndex < index &&
          h.line >= target.startLine &&
          h.line <= target.endLine;
        for (let i = 0; i < state.forwardHits.length; i++) {
          if (countsBefore(i, state.forwardHits[i])) occurrence += 1;
        }
        const tailStart = state.total - state.tailHits.length;
        for (let j = 0; j < state.tailHits.length; j++) {
          const globalIndex = tailStart + j;
          if (
            globalIndex >= state.forwardHits.length &&
            countsBefore(globalIndex, state.tailHits[j])
          ) {
            occurrence += 1;
          }
        }
        const attempt = (retries: number) => {
          if (
            signal.aborted ||
            requestId !== searchRequestRef.current ||
            pagedSearchRef.current !== state
          ) {
            return;
          }
          const blockEl = document.querySelector<HTMLElement>(
            `[data-index="${target.blockIndex}"]`,
          );
          if (!blockEl) {
            if (retries > 0) setTimeout(() => attempt(retries - 1), 120);
            return;
          }
          const spans = highlightWithin(blockEl, query);
          highlightSpansRef.current = spans;
          const focused = spans[occurrence] ?? spans[0];
          spans.forEach((span) => {
            span.style.background =
              span === focused
                ? "var(--search-highlight-active, rgba(255,255,0,0.5))"
                : "var(--search-highlight, rgba(255,255,0,0.25))";
          });
          const scrollContainer = getScrollContainer();
          if (!focused || !scrollContainer) return;
          const containerRect = scrollContainer.getBoundingClientRect();
          const targetRect = focused.getBoundingClientRect();
          const offset =
            targetRect.top - containerRect.top + scrollContainer.scrollTop;
          scrollContainer.scrollTo({
            top:
              offset - scrollContainer.clientHeight / 2 + targetRect.height / 2,
            behavior: "smooth",
          });
        };
        setTimeout(() => attempt(3), 150);
      })();
    },
    [
      clearHighlights,
      getScrollContainer,
      highlightWithin,
      scrollToLine,
      ensurePagedHit,
    ],
  );

  // 搜索高亮
  const performSearch = useCallback(
    (query: string) => {
      // 清除之前的高亮
      clearHighlights();
      const requestId = ++searchRequestRef.current;
      pagedSearchRef.current = null;
      scrollAbortRef.current?.abort();
      scrollAbortRef.current = null;

      if (!query.trim()) {
        blockMatchesRef.current = [];
        setSearchResultCount(0);
        return;
      }

      // ── 文档会话（分页）模式：Rust 内搜索全文，按行号跳转 ──
      const session = currentFilePath
        ? useDocumentStore.getState().sessions[currentFilePath]
        : undefined;
      const sessionDocId = session?.docId ?? null;
      if (
        scrollToLine &&
        session &&
        sessionDocId !== null &&
        pagedVersion !== undefined
      ) {
        activeQueryRef.current = query;
        void (async () => {
          try {
            const page = await searchDocumentFirstPage(
              sessionDocId,
              query,
              session.version,
            );
            if (requestId !== searchRequestRef.current) return;
            const total = page.total_matches ?? page.matches.length;
            pagedSearchRef.current = {
              query,
              docId: sessionDocId,
              version: session.version,
              total,
              forwardHits: page.matches,
              forwardCursor: page.next_cursor,
              tailHits: [],
              tailCursor: null,
              tailLoaded: false,
              queue: Promise.resolve(),
            };
            setSearchResultCount(total);
            if (total > 0) {
              // 先归位再置 0，确保命中下标未变化时 effect 仍会触发跳转
              setCurrentSearchIndex(-1);
              setTimeout(() => {
                if (requestId === searchRequestRef.current) {
                  setCurrentSearchIndex(0);
                }
              }, 0);
            }
          } catch (err) {
            if (requestId !== searchRequestRef.current) return;
            if (!isStaleDocumentError(err)) {
              console.error("Document search failed:", err);
            }
            setSearchResultCount(0);
          }
        })();
        return;
      }

      // ── 虚拟滚动模式：按解析块搜索全文，再滚动到块并就地高亮 ──
      if (scrollToBlockIndex) {
        activeQueryRef.current = query;
        const lowerQuery = query.toLowerCase();
        const { blocks } = parseMarkdownBlocks(currentContent);
        const matches: { blockIndex: number; occurrence: number }[] = [];

        blocks.forEach((block, blockIndex) => {
          const raw = (block.raw || "").toLowerCase();
          let from = 0;
          let occurrence = 0;
          while (true) {
            const idx = raw.indexOf(lowerQuery, from);
            if (idx === -1) break;
            matches.push({ blockIndex, occurrence });
            occurrence += 1;
            from = idx + lowerQuery.length;
          }
        });

        blockMatchesRef.current = matches;
        setSearchResultCount(matches.length);
        if (matches.length > 0) {
          // 先归位再置 0，确保命中下标未变化时 effect 仍会触发跳转
          setCurrentSearchIndex(-1);
          setTimeout(() => setCurrentSearchIndex(0), 0);
        }
        return;
      }

      // 在 markdown-body 中搜索
      const container = queryActiveMarkdownBody();
      if (!container) {
        setSearchResultCount(0);
        return;
      }

      const matches: HTMLSpanElement[] = [];
      const walker = document.createTreeWalker(
        container,
        NodeFilter.SHOW_TEXT,
        null,
      );

      const nodesToReplace: { node: Text; parent: Node }[] = [];

      while (walker.nextNode()) {
        const textNode = walker.currentNode as Text;
        const text = textNode.textContent || "";
        const lowerText = text.toLowerCase();
        const lowerQuery = query.toLowerCase();
        if (lowerText.indexOf(lowerQuery) !== -1) {
          const parent = textNode.parentNode;
          if (parent) {
            nodesToReplace.push({ node: textNode, parent });
          }
        }
      }

      for (const { node, parent } of nodesToReplace) {
        const text = node.textContent || "";
        const lowerText = text.toLowerCase();
        const lowerQuery = query.toLowerCase();
        let lastIndex = 0;

        const fragment = document.createDocumentFragment();

        while (true) {
          const idx = lowerText.indexOf(lowerQuery, lastIndex);
          if (idx === -1) break;

          // 匹配前的文本
          if (idx > lastIndex) {
            fragment.appendChild(
              document.createTextNode(text.slice(lastIndex, idx)),
            );
          }

          // 高亮匹配文本
          const span = document.createElement("span");
          span.textContent = text.slice(idx, idx + query.length);
          span.style.background = "var(--search-highlight, rgba(255,255,0,0.25))";
          span.style.color = "inherit";
          span.style.borderRadius = "2px";
          span.style.padding = "0 1px";
          span.className = "search-highlight";
          fragment.appendChild(span);
          matches.push(span);

          lastIndex = idx + query.length;
        }

        // 剩余文本
        if (lastIndex < text.length) {
          fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
        }

        parent.replaceChild(fragment, node);
      }

      highlightSpansRef.current = matches;
      setSearchResultCount(matches.length);

      // 滚动到第一个匹配（使用 container.scrollTo，禁止 scrollIntoView）
      if (matches.length > 0) {
        scrollToMatch(0, matches);
        setCurrentSearchIndex(0);
      }
    },
    [
      clearHighlights,
      setSearchResultCount,
      setCurrentSearchIndex,
      getScrollContainer,
      scrollToMatch,
      scrollToBlockIndex,
      scrollToLine,
      currentContent,
      currentFilePath,
      pagedVersion,
    ],
  );

  // 点击搜索框外部时自动关闭
  useEffect(() => {
    if (!isSearchOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-search-bar]")) {
        clearHighlights();
        closeSearch();
      }
    };

    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleMouseDown);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [isSearchOpen, closeSearch, clearHighlights]);

  // 监听 currentSearchIndex 变化，跳转到对应匹配
  useEffect(() => {
    if (currentSearchIndex < 0) return;
    if (scrollToLine && (pagedSearchRef.current?.total ?? 0) > 0) {
      gotoPagedMatch(currentSearchIndex);
    } else if (scrollToBlockIndex) {
      gotoBlockMatch(currentSearchIndex);
    } else {
      scrollToMatch(currentSearchIndex);
    }
  }, [
    currentSearchIndex,
    scrollToLine,
    scrollToBlockIndex,
    gotoPagedMatch,
    gotoBlockMatch,
    scrollToMatch,
  ]);

  // 输入变化时重新搜索（debounce）；分页大文档收紧防抖以保障首屏响应
  const effectiveSearchDebounceMs =
    scrollToLine && pagedVersion !== undefined
      ? Math.min(interactionConfig.searchDebounceMs, 50)
      : interactionConfig.searchDebounceMs;
  useEffect(() => {
    const timer = setTimeout(() => {
      performSearch(searchQuery);
    }, effectiveSearchDebounceMs);

    return () => clearTimeout(timer);
  }, [searchQuery, performSearch, effectiveSearchDebounceMs]);

  // 键盘事件
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (e.shiftKey) {
          prevMatch();
        } else {
          nextMatch();
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        clearHighlights();
        closeSearch();
      }
    },
    [nextMatch, prevMatch, closeSearch, clearHighlights],
  );

  if (!isSearchOpen) return null;

  const matchCount = searchResultCount;
  const displayIndex = currentSearchIndex >= 0 ? currentSearchIndex + 1 : 0;

  return (
    <div
      data-search-bar
      // 不用 `-translate-x-1/2`：见 FloatingTOC.tsx 同款问题注释（@zenuml/core 注入的未分层
      // 通用选择器会重置 `--tw-translate-x/y`，让 Tailwind v4 的 transform 工具类失效）
      className="fixed z-[55] top-[48px] left-1/2 flex items-center gap-2 px-3 py-2 rounded-lg border shadow-[0_4px_20px_rgba(0,0,0,0.4)] min-w-[360px]"
      style={{
        transform: "translateX(-50%)",
        background: "var(--bg-sidebar, #1A1A2E)",
        borderColor: "rgba(100, 200, 200, 0.15)",
      }}
    >
      {/* 搜索图标 */}
      <svg
        aria-hidden="true"
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        stroke="var(--text-muted)"
        strokeWidth="1.5"
        className="shrink-0"
      >
        <circle cx="6" cy="6" r="4.5" />
        <path d="M9.5 9.5L13 13" />
      </svg>

      {/* 输入框 */}
      <input
        ref={inputRef}
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={t("reader.search")}
        aria-label={t("reader.search")}
        className="flex-1 bg-transparent text-[13px] outline-none border-none min-w-0"
        style={{
          color: "var(--text-primary)",
          caretColor: "var(--accent-cyan)",
        }}
      />

      {/* 匹配计数 */}
      {matchCount > 0 && (
        <span
          className="text-xs shrink-0 whitespace-nowrap"
          style={{
            color: "var(--text-muted)",
          }}
        >
          {displayIndex}/{matchCount}
        </span>
      )}

      {/* 上一个 */}
      {matchCount > 0 && (
        <button
          onClick={prevMatch}
          className="flex items-center justify-center shrink-0 bg-transparent border-none cursor-pointer p-0.5"
          style={{
            color: "var(--text-secondary)",
          }}
          aria-label={t("reader.prevMatch")}
          data-hint={t("reader.prevMatchHint")}
        >
          <svg
            aria-hidden="true"
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          >
            <path d="M6 9L3 6L6 3" />
          </svg>
        </button>
      )}

      {/* 下一个 */}
      {matchCount > 0 && (
        <button
          onClick={nextMatch}
          className="flex items-center justify-center shrink-0 bg-transparent border-none cursor-pointer p-0.5"
          style={{
            color: "var(--text-secondary)",
          }}
          aria-label={t("reader.nextMatch")}
          data-hint={t("reader.nextMatchHint")}
        >
          <svg
            aria-hidden="true"
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          >
            <path d="M6 3L9 6L6 9" />
          </svg>
        </button>
      )}

      {/* 关闭 */}
      <button
        onClick={() => {
          clearHighlights();
          closeSearch();
        }}
        aria-label="关闭搜索"
        className="flex items-center justify-center shrink-0 bg-transparent border-none cursor-pointer p-0.5"
        style={{
          color: "var(--text-muted)",
        }}
      >
        <svg
          aria-hidden="true"
          width="10"
          height="10"
          viewBox="0 0 10 10"
          stroke="currentColor"
          strokeWidth="1.2"
        >
          <line x1="0" y1="0" x2="10" y2="10" />
          <line x1="10" y1="0" x2="0" y2="10" />
        </svg>
      </button>
    </div>
  );
});

SearchBar.displayName = "SearchBar";

export default SearchBar;
