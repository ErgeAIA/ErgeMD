import { useActiveConfig } from "@/hooks/useActiveConfig";
import type { MarkdownBlock, VirtualTocItem } from "@/types/markdownBlock";
import {
  createPagedChunkedParser,
  parseMarkdownBlocks,
  parseMarkdownBlocksChunked,
} from "@/utils/markdownBlocks";
import {
  fetchDocumentLinesRange,
  isStaleDocumentError,
} from "@/utils/documentClient";
import { useVirtualizer } from "@tanstack/react-virtual";
import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import MarkdownBlockView from "./MarkdownBlockView";
import { useReaderStore, type LineScrollTarget } from "@/stores/readerStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTranslation } from "react-i18next";

// ── 公开接口 ──────────────────────────────────────────

export interface VirtualMarkdownViewHandle {
  /** 返回目标 block 起始位置在滚动容器内容坐标系下的当前估计值（包含虚拟列表父容器偏移） */
  getBlockScrollOffset(index: number): number | null;
}

interface VirtualMarkdownViewProps {
  filePath: string;
  content: string;
  totalLines: number;
  /** Rust 文档会话 ID：存在时按页从 Rust 取行，content 为空 */
  docId?: number;
  /** Rust 文档会话版本：编辑/重载后变化触发重新解析 */
  docVersion?: number;
  scrollContainerRef: React.RefObject<HTMLElement | null>;
  onTocReady?: (items: VirtualTocItem[]) => void;
}

// ── 组件 ──────────────────────────────────────────────

const VirtualMarkdownView = React.forwardRef<
  VirtualMarkdownViewHandle,
  VirtualMarkdownViewProps
>(
  (
    {
      filePath,
      content,
      totalLines,
      docId,
      docVersion,
      scrollContainerRef,
      onTocReady,
    },
    ref,
  ) => {
    const { t } = useTranslation();
    const config = useActiveConfig();
    const exportMode = useReaderStore((s) => s.exportMode);
    const showLineNumbers = useSettingsStore(
      (s) => s.readingSettings.showLineNumbers,
    );

    const paged = docId !== undefined;
    const isChunked = paged || totalLines >= config.performance.chunkedThreshold;

    const [blocks, setBlocks] = useState<MarkdownBlock[]>([]);
    const blocksRef = useRef<MarkdownBlock[]>([]);
    const [tocItems, setTocItems] = useState<VirtualTocItem[]>([]);
    const [referenceDefinitions, setReferenceDefinitions] = useState("");
    const [pagedLoading, setPagedLoading] = useState(false);
    const [pagedError, setPagedError] = useState(false);
    const [pagedExport, setPagedExport] = useState<{
      blocks: MarkdownBlock[];
      referenceDefinitions: string;
    } | null>(null);
    const chunkedStateRef = useRef<ReturnType<
      typeof parseMarkdownBlocksChunked
    > | null>(null);
    const pagedStateRef = useRef<Awaited<
      ReturnType<typeof createPagedChunkedParser>
    > | null>(null);
    const parseQueueRef = useRef<Promise<unknown>>(Promise.resolve());
    const generationRef = useRef(0);
    const isParsingRef = useRef(false);
    /** 合并并发深行跳转：只让最新一次继续向目标行解析 */
    const scrollToLineSeqRef = useRef(0);

    const replaceBlocks = useCallback((next: MarkdownBlock[]) => {
      blocksRef.current = next;
      setBlocks(next);
    }, []);

    const appendChunk = useCallback(
      (newBlocks: MarkdownBlock[], newToc: VirtualTocItem[], refDefs: string[]) => {
        if (newBlocks.length > 0) {
          const next = [...blocksRef.current, ...newBlocks];
          blocksRef.current = next;
          setBlocks(next);
          setTocItems((prev) => [...prev, ...newToc]);
        }
        if (refDefs.length > 0) {
          setReferenceDefinitions((prev) =>
            prev ? `${prev}\n${refDefs.join("\n")}` : refDefs.join("\n"),
          );
        }
      },
      [],
    );

    useEffect(() => {
      const gen = ++generationRef.current;
      parseQueueRef.current = Promise.resolve();
      isParsingRef.current = false;
      pagedStateRef.current = null;
      chunkedStateRef.current = null;

      if (paged) {
        if (docId === undefined) return;
        const version = docVersion ?? 0;
        setPagedLoading(true);
        setPagedError(false);
        setPagedExport(null);
        replaceBlocks([]);
        setTocItems([]);
        setReferenceDefinitions("");

        (async () => {
          try {
            const parser = await createPagedChunkedParser({
              totalLines,
              docFingerprint: `doc:${docId}:${version}:${totalLines}`,
              performanceConfig: config.performance,
              fetchLines: (startLine, count) =>
                fetchDocumentLinesRange(docId, startLine, count, version),
            });
            if (gen !== generationRef.current) return;
            pagedStateRef.current = parser;
            replaceBlocks(parser.initialBlocks);
            setTocItems(parser.initialTocItems);
            setReferenceDefinitions(parser.referenceDefinitions);
            setPagedLoading(false);
          } catch (err) {
            if (gen !== generationRef.current) return;
            if (!isStaleDocumentError(err)) {
              console.error("Failed to load paged document:", err);
            }
            setPagedError(true);
            setPagedLoading(false);
          }
        })();

        return () => {
          generationRef.current += 1;
        };
      }

      setPagedLoading(false);
      setPagedError(false);
      setPagedExport(null);

      if (!isChunked) {
        const {
          blocks: b,
          tocItems: t,
          referenceDefinitions: r,
        } = parseMarkdownBlocks(content);
        replaceBlocks(b);
        setTocItems(t);
        setReferenceDefinitions(r);
        return;
      }

      const state = parseMarkdownBlocksChunked(content, {
        performanceConfig: config.performance,
      });
      chunkedStateRef.current = state;
      replaceBlocks(state.initialBlocks);
      setTocItems(state.initialTocItems);
      setReferenceDefinitions(state.referenceDefinitions);
    }, [
      content,
      isChunked,
      paged,
      docId,
      docVersion,
      totalLines,
      config.performance,
      replaceBlocks,
    ]);

    useEffect(() => {
      onTocReady?.(tocItems);
    }, [tocItems, onTocReady]);

    const parseNextChunk = useCallback(() => {
      if (isParsingRef.current) return;

      if (paged) {
        const parser = pagedStateRef.current;
        if (!parser) return;
        isParsingRef.current = true;
        const gen = generationRef.current;
        const run = parseQueueRef.current.then(async () => {
          try {
            const result = await parser.parseNextChunk(blocksRef.current.length);
            if (gen !== generationRef.current) return;
            appendChunk(result.blocks, result.tocItems, result.refDefLines);
          } catch (err) {
            if (!isStaleDocumentError(err)) {
              console.error("Failed to parse next document page:", err);
            }
          }
        });
        parseQueueRef.current = run.catch(() => {});
        void run.finally(() => {
          isParsingRef.current = false;
        });
        return;
      }

      if (!chunkedStateRef.current) return;
      isParsingRef.current = true;

      requestAnimationFrame(() => {
        const result = chunkedStateRef.current!.parseNextChunk(
          blocksRef.current.length,
        );
        appendChunk(result.blocks, result.tocItems, result.refDefLines);
        isParsingRef.current = false;
      });
    }, [paged, appendChunk]);

    // 导出模式下按需全量解析，确保离屏 block（尤其 mermaid）也进入产物
    const exportParse = useMemo(
      () => (exportMode && !paged ? parseMarkdownBlocks(content) : null),
      [exportMode, paged, content],
    );

    // 分页模式：导出前按页解析全文 blocks（保持 DOM 单一导出管线）
    useEffect(() => {
      if (!paged || docId === undefined || !filePath) {
        return;
      }
      const version = docVersion ?? 0;
      const prepare = async () => {
        const parser = await createPagedChunkedParser({
          totalLines,
          docFingerprint: `export:${docId}:${version}:${totalLines}`,
          performanceConfig: config.performance,
          fetchLines: (startLine, count) =>
            fetchDocumentLinesRange(docId, startLine, count, version),
        });
        const allBlocks = [...parser.initialBlocks];
        let refDefs = parser.referenceDefinitions;
        let done = false;
        while (!done) {
          const result = await parser.parseNextChunk(allBlocks.length);
          allBlocks.push(...result.blocks);
          if (result.refDefLines.length > 0) {
            refDefs = refDefs
              ? `${refDefs}\n${result.refDefLines.join("\n")}`
              : result.refDefLines.join("\n");
          }
          done = result.done;
        }
        setPagedExport({ blocks: allBlocks, referenceDefinitions: refDefs });
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve()),
          ),
        );
      };
      useReaderStore.getState().setPagedExportPreparer(filePath, prepare);
      return () => useReaderStore.getState().setPagedExportPreparer(filePath, null);
    }, [filePath, paged, docId, docVersion, totalLines, config.performance]);

    useEffect(() => {
      if (!exportMode) setPagedExport(null);
    }, [exportMode]);

    // ── 虚拟列表 ──
    const parentRef = useRef<HTMLDivElement>(null);

    const virtualizer = useVirtualizer({
      count: blocks.length,
      getScrollElement: () => scrollContainerRef.current,
      estimateSize: (index) => {
        const block = blocks[index];
        if (!block) return config.virtualSizes.defaultBase;

        const { virtualSizes } = config;
        switch (block.type) {
          case "blank":
            return virtualSizes.blank;
          case "thematicBreak":
            return virtualSizes.thematicBreak;
          case "heading":
            return (
              virtualSizes.headingBase +
              (4 - (block.headingLevel ?? 1)) * virtualSizes.headingLevelDiff
            );
          case "mermaid":
            return virtualSizes.mermaid;
          case "plantuml":
            return virtualSizes.plantuml;
          case "code":
            return Math.max(
              virtualSizes.codeBase,
              (block.endLine - block.startLine + 1) * virtualSizes.codeLine +
                virtualSizes.codeBase,
            );
          case "table":
            return Math.max(
              virtualSizes.tableBase,
              (block.endLine - block.startLine + 1) * virtualSizes.tableLine,
            );
          default:
            return Math.max(
              virtualSizes.defaultBase,
              (block.endLine - block.startLine + 1) * virtualSizes.defaultLine,
            );
        }
      },
      overscan: config.performance.virtualOverscan,
    });

    // ── 滚动时通知当前 active block 并触发按需解析 ──
    useEffect(() => {
      const container = scrollContainerRef.current;
      if (!container) return;

      let rafId: number | null = null;

      const onScroll = () => {
        if (rafId !== null) return;
        rafId = requestAnimationFrame(() => {
          rafId = null;
          const visibleRange = virtualizer.getVirtualItems();
          if (visibleRange.length > 0) {
            const lastVisibleIndex = visibleRange[visibleRange.length - 1].index;
            if (isChunked && lastVisibleIndex >= blocks.length - 5) {
              parseNextChunk();
            }
          }
        });
      };

      container.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        container.removeEventListener("scroll", onScroll);
        if (rafId !== null) cancelAnimationFrame(rafId);
      };
    }, [
      scrollContainerRef,
      virtualizer,
      isChunked,
      blocks.length,
      parseNextChunk,
    ]);

    // ── 暴露目标 block 的实时偏移，供 TOC 跳转控制器读取 ──
    useImperativeHandle(
      ref,
      () => ({
        getBlockScrollOffset(index: number) {
          const offsetInfo = virtualizer.getOffsetForIndex(index, "start");
          if (!offsetInfo) return null;

          const container = scrollContainerRef.current;
          const parent = parentRef.current;
          let parentOffset = 0;
          if (container && parent) {
            const containerRect = container.getBoundingClientRect();
            const parentRect = parent.getBoundingClientRect();
            parentOffset =
              parentRect.top - containerRect.top + container.scrollTop;
          }
          return offsetInfo[0] + parentOffset;
        },
      }),
      [virtualizer, scrollContainerRef],
    );

    // ── 分页模式：按行号惰性解析并滚动（Rust 搜索跳转使用） ──
    const scrollToLine = useCallback(
      async (
        line: number,
        signal?: AbortSignal,
      ): Promise<LineScrollTarget | null> => {
        if (!paged || signal?.aborted) return null;
        const gen = generationRef.current;
        const seq = ++scrollToLineSeqRef.current;
        const isCancelled = () =>
          signal?.aborted === true ||
          gen !== generationRef.current ||
          seq !== scrollToLineSeqRef.current;
        const findIndex = () =>
          blocksRef.current.findIndex(
            (b) => line >= b.startLine && line <= b.endLine,
          );

        let index = findIndex();
        let appended = false;
        while (index === -1) {
          if (isCancelled()) return null;
          const parser = pagedStateRef.current;
          if (!parser) return null;
          const run = parseQueueRef.current.then(() =>
            parser.parseNextChunk(blocksRef.current.length),
          );
          parseQueueRef.current = run.catch(() => {});
          let result;
          try {
            result = await run;
          } catch (err) {
            if (!isStaleDocumentError(err)) {
              console.error("Failed to scroll to document line:", err);
            }
            return null;
          }
          if (gen !== generationRef.current) return null;
          if (result.blocks.length > 0) appended = true;
          // 已解析出的块必须提交，保持 parser 游标与 blocksRef 一致；
          // 取消只阻止继续解析下一块，不丢弃已产生的有效块。
          appendChunk(result.blocks, result.tocItems, result.refDefLines);
          index = findIndex();
          if (result.done) break;
        }
        if (isCancelled()) return null;
        let blockIndex = findIndex();
        if (blockIndex === -1) {
          // 命中的行可能落在无 block 的引用定义等区域：退化到最近的后继块
          blockIndex = blocksRef.current.findIndex((b) => b.startLine >= line);
          if (blockIndex === -1) blockIndex = blocksRef.current.length - 1;
        }
        if (blockIndex < 0) return null;
        if (appended) {
          // 等 React 提交新 blocks，virtualizer 的 count 更新后再滚动
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
          if (isCancelled()) return null;
        }
        const block = blocksRef.current[blockIndex];
        const firstVisibleIndex = virtualizer.getVirtualItems()[0]?.index ?? 0;
        const isFarJump = Math.abs(blockIndex - firstVisibleIndex) > 50;
        virtualizer.scrollToIndex(blockIndex, {
          align: "center",
          // 深行跳转距离极大时避免长时间平滑滚动动画，直接定位到目标行
          behavior: isFarJump ? "auto" : "smooth",
        });
        return {
          blockIndex,
          startLine: block.startLine,
          endLine: block.endLine,
        };
      },
      [paged, virtualizer, appendChunk],
    );

    // ── 向搜索注册块级/行级跳转 ──
    const setScrollToBlockIndex = useReaderStore((s) => s.setScrollToBlockIndex);
    const setScrollToLine = useReaderStore((s) => s.setScrollToLine);
    useEffect(() => {
      if (!filePath) return;
      setScrollToBlockIndex(filePath, (index) => {
        virtualizer.scrollToIndex(index, { align: "center", behavior: "smooth" });
      });
      return () => setScrollToBlockIndex(filePath, null);
    }, [filePath, setScrollToBlockIndex, virtualizer]);

    useEffect(() => {
      if (!paged || !filePath) {
        return;
      }
      setScrollToLine(filePath, scrollToLine);
      return () => setScrollToLine(filePath, null);
    }, [filePath, paged, scrollToLine, setScrollToLine]);

    // ── 导出模式：进入时保存滚动位置，退出时恢复，避免阅读视图跳动 ──
    const savedScrollTop = useRef(0);
    const didEnterExport = useRef(false);
    useEffect(() => {
      const container = scrollContainerRef.current;
      if (!container) return;
      if (exportMode) {
        savedScrollTop.current = container.scrollTop;
        didEnterExport.current = true;
      } else if (didEnterExport.current) {
        container.scrollTop = savedScrollTop.current;
        didEnterExport.current = false;
      }
    }, [exportMode, scrollContainerRef]);

    // ── 渲染 ──
    const totalSize = virtualizer.getTotalSize();

    const exportBlocks = paged ? pagedExport?.blocks : exportParse?.blocks;
    const exportRefDefs = paged
      ? pagedExport?.referenceDefinitions ?? ""
      : exportParse?.referenceDefinitions ?? "";

    if (exportMode && exportBlocks) {
      return (
        <div
          ref={parentRef}
          className="markdown-body"
          style={{ width: "100%", minHeight: "100%" }}
        >
          <div>
            {exportBlocks.map((block, index) => (
              <MarkdownBlockView
                key={index}
                block={block}
                referenceDefinitions={exportRefDefs}
                hideDataRaw
              />
            ))}
          </div>
        </div>
      );
    }

    if (blocks.length === 0) {
      if (pagedLoading) {
        return <div style={{ padding: "1em", minHeight: "1em" }} />;
      }
      if (paged && !pagedError) {
        return <div style={{ padding: "1em", minHeight: "1em" }} />;
      }
      return (
        <div style={{ padding: "1em", color: "var(--text-muted)" }}>
          {t("reader.parseError")}
        </div>
      );
    }

    return (
      <div
        ref={parentRef}
        className="markdown-body"
        style={{
          width: "100%",
          minHeight: "100%",
        }}
      >
        <div
          style={{
            height: `${totalSize}px`,
            width: "100%",
            position: "relative",
          }}
        >
          {virtualizer.getVirtualItems().map((virtualItem) => {
            const block = blocks[virtualItem.index];

            return (
              <div
                key={virtualItem.key}
                data-index={virtualItem.index}
                ref={virtualizer.measureElement}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  transform: `translateY(${virtualItem.start}px)`,
                }}
              >
                {showLineNumbers && block.type !== "blank" && (
                  <span className="markdown-line-number" aria-hidden="true">
                    {block.startLine + 1}
                  </span>
                )}
                <MarkdownBlockView
                  block={block}
                  referenceDefinitions={referenceDefinitions}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  },
);

VirtualMarkdownView.displayName = "VirtualMarkdownView";

export default VirtualMarkdownView;
