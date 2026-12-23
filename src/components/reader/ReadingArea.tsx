import { useActiveConfig } from "@/hooks/useActiveConfig";
import { useFileStore } from "@/stores/fileStore";
import { useDocumentStore } from "@/stores/documentStore";
import type { VirtualTocItem } from "@/types/markdownBlock";
import { countLines } from "@/utils/autoConfig";
import {
  findHeadingElement,
  measureHeadingScrollTop,
  startTocScroll,
  type TocScrollTarget,
} from "@/utils/tocScrollController";
import { setTocJumpActive } from "@/utils/tocJumpActivity";
import { Component, memo, useEffect, useMemo, useRef, useState } from "react";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  cacheScrollPercentage,
  getCachedPercentage,
  loadReadingProgress,
} from "../../utils/readingProgress";
import FloatingTOC from "./FloatingTOC";
import MarkdownView from "./MarkdownView";
import type { VirtualMarkdownViewHandle } from "./VirtualMarkdownView";
import VirtualMarkdownView from "./VirtualMarkdownView";

interface ReadingAreaProps {
  /** 文件路径，用于缓存 key 和进度恢复 */
  filePath: string;
  /** markdown 内容 */
  content: string;
  /** 是否为当前活跃 Tab（控制 FloatingTOC 显隐和 scroll listener 注册） */
  isActive: boolean;
  /** 通知父组件当前 Tab 的 scroll 元素 */
  onScrollReady?: (el: HTMLElement | null) => void;
}

/**
 * 独立的阅读区域实例。
 * 每个 Tab 持有一个，切 Tab 时只切换 CSS display，不销毁不重建。
 *
 * 小文档（<2000 行）用传统 MarkdownView 一次性渲染，快速且无感知延迟。
 * 大文档（>=2000 行）用 VirtualMarkdownView 虚拟列表，只渲染视口附近 blocks。
 */
const ReadingArea = memo(
  ({ filePath, content, isActive, onScrollReady }: ReadingAreaProps) => {
    const config = useActiveConfig();
    const readingSettings = useSettingsStore((s) => s.readingSettings);
    const session = useDocumentStore((s) => s.sessions[filePath]);
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const virtualMarkdownRef = useRef<VirtualMarkdownViewHandle>(null);
    // 当前 TOC 跳转动画的取消函数
    const stopTocScrollRef = useRef<(() => void) | null>(null);

    // 判断是否使用虚拟列表（Rust 文档会话模式下内容为空，行数取元数据并强制虚拟视图）
    const contentLineCount = useMemo(() => countLines(content), [content]);
    const lineCount = session ? session.lineCount : contentLineCount;

    const useVirtual =
      session !== undefined || lineCount >= config.performance.virtualThreshold;

    // 虚拟列表模式的 TOC：由 VirtualMarkdownView 的解析器经 onTocReady 上行。
    // 单一解析源——不再为取 TOC 对全文额外调用一次 parseMarkdownBlocks（审计 M1）
    const [virtualTocItems, setVirtualTocItems] = useState<VirtualTocItem[]>([]);

    // 通知父组件 scroll 元素已就绪（仅活跃 Tab）
    useEffect(() => {
      if (isActive) {
        onScrollReady?.(scrollContainerRef.current);
      }
      return () => {
        if (isActive) onScrollReady?.(null);
      };
    }, [isActive, onScrollReady]);

    // 卸载或切换文档时停止进行中的 TOC 滚动动画
    useEffect(() => {
      return () => {
        stopTocScrollRef.current?.();
        stopTocScrollRef.current = null;
      };
    }, [filePath]);

    // scroll listener：实时将百分比写入内存缓存
    useEffect(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const onScroll = () => {
        const sh = el.scrollHeight - el.clientHeight;
        if (sh > 0) {
          cacheScrollPercentage(filePath, (el.scrollTop / sh) * 100);
        }
      };
      el.addEventListener("scroll", onScroll, { passive: true });
      return () => el.removeEventListener("scroll", onScroll);
    }, [filePath]);

    // 文件切换时恢复滚动位置 —— 用 ResizeObserver 持续修正
    useEffect(() => {
      const el = scrollContainerRef.current;
      if (!el) return;

      let cancelled = false;
      let targetPct: number | null = null;
      let userInteracted = false;
      let restored = false; // ★ 新增：标记是否已完成初始滚动恢复
      const startTime = Date.now();

      const onWheel = () => {
        userInteracted = true;
      };
      const onTouchMove = () => {
        userInteracted = true;
      };
      const onKeyDown = () => {
        userInteracted = true;
      };
      el.addEventListener("wheel", onWheel, { passive: true });
      el.addEventListener("touchmove", onTouchMove, { passive: true });
      el.addEventListener("keydown", onKeyDown);

      const applyScroll = () => {
        // ★ 修复：只有未完成恢复且未用户交互时才应用
        if (cancelled || userInteracted || restored || targetPct == null) return;
        const sh = el.scrollHeight - el.clientHeight;
        if (sh > 0) {
          el.scrollTop = (targetPct / 100) * sh;
          // ★ 关键：应用成功后标记为已恢复，防止后续 ResizeObserver 干扰
          restored = true;
          targetPct = null;
        }
      };

      const ro = new ResizeObserver(() => {
        applyScroll();
        if (Date.now() - startTime > 3000) {
          ro.disconnect();
        }
      });

      const startRestore = (pct: number) => {
        targetPct = pct;
        restored = false; // 重置恢复标记
        el.scrollTop = 0;
        requestAnimationFrame(() => {
          applyScroll();
          const inner = el.firstElementChild;
          if (inner) ro.observe(inner);
        });
      };

      const cachedPct = getCachedPercentage(filePath);
      if (cachedPct !== undefined && cachedPct > 0) {
        startRestore(cachedPct);
      } else {
        el.scrollTop = 0;
        loadReadingProgress(filePath).then((pct) => {
          if (cancelled) return;
          if (pct != null && pct > 0) startRestore(pct);
        });
      }

      return () => {
        cancelled = true;
        ro.disconnect();
        el.removeEventListener("wheel", onWheel);
        el.removeEventListener("touchmove", onTouchMove);
        el.removeEventListener("keydown", onKeyDown);
      };
    }, [filePath]);

    return (
      <>
        {isActive && (
          <TOCErrorBoundary>
            <FloatingTOC
              scrollContainerRef={scrollContainerRef}
              items={useVirtual ? virtualTocItems : undefined}
              onScrollToBlock={(tocIndex) => {
                const container = scrollContainerRef.current;
                if (!container) return;
                const scrollOffset = config.toc.scrollOffset;
                stopTocScrollRef.current?.();
                stopTocScrollRef.current = null;

                const startJump = (target: TocScrollTarget) => {
                  setTocJumpActive(true);
                  stopTocScrollRef.current = startTocScroll({
                    container,
                    target,
                    onFinish: () => {
                      stopTocScrollRef.current = null;
                      setTocJumpActive(false);
                    },
                  });
                };

                if (useVirtual) {
                  const targetVirtualTocItem = virtualTocItems[tocIndex];
                  const blockIndex = targetVirtualTocItem?.blockIndex;
                  const headingId = targetVirtualTocItem?.id;
                  if (blockIndex === undefined || !headingId) return;

                  startJump({
                    getTarget: (scrollEl) => {
                      const heading = findHeadingElement(scrollEl, headingId);
                      if (heading) {
                        return {
                          scrollTop: measureHeadingScrollTop(
                            scrollEl,
                            heading,
                            scrollOffset,
                          ),
                          exact: true,
                        };
                      }
                      const blockOffset =
                        virtualMarkdownRef.current?.getBlockScrollOffset(
                          blockIndex,
                        );
                      if (blockOffset == null) return null;
                      return {
                        scrollTop: blockOffset - scrollOffset,
                        exact: false,
                      };
                    },
                  });
                } else {
                  const tocItems = useFileStore.getState().tocItems;
                  const targetItem = tocItems[tocIndex];
                  if (!targetItem?.id) return;
                  const headingId = targetItem.id;
                  if (!findHeadingElement(container, headingId)) return;

                  startJump({
                    getTarget: (scrollEl) => {
                      const heading = findHeadingElement(scrollEl, headingId);
                      if (!heading) return null;
                      return {
                        scrollTop: measureHeadingScrollTop(
                          scrollEl,
                          heading,
                          scrollOffset,
                        ),
                        exact: true,
                      };
                    },
                  });
                }
              }}
            />
          </TOCErrorBoundary>
        )}
        <div
          style={{
            display: isActive ? "block" : "none",
          }}
        >
          <div
            ref={scrollContainerRef}
            className="reading-scroll-container w-full h-screen overflow-y-auto overflow-x-hidden"
            data-scroll-container="true"
          >
            <div
              style={{
                maxWidth: `${readingSettings.pageWidth}px`,
                fontSize: `${readingSettings.fontSize}px`,
                fontFamily: readingSettings.fontFamily,
                lineHeight: readingSettings.lineHeight,
                letterSpacing: `${readingSettings.letterSpacing}px`,
                padding: "2em 3em",
                margin: "0 auto",
              }}
            >
              {session && session.docId === null ? (
                <div style={{ padding: "1em", minHeight: "1em" }} />
              ) : useVirtual ? (
                <VirtualMarkdownView
                  ref={virtualMarkdownRef}
                  filePath={filePath}
                  content={content}
                  totalLines={lineCount}
                  docId={session?.docId ?? undefined}
                  docVersion={session?.version}
                  scrollContainerRef={scrollContainerRef}
                  onTocReady={setVirtualTocItems}
                />
              ) : (
                <MarkdownView content={content} />
              )}
            </div>
          </div>
        </div>
      </>
    );
  },
);

ReadingArea.displayName = "ReadingArea";

class TOCErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export default ReadingArea;
