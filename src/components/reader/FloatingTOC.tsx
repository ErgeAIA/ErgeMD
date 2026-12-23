import ContextMenu from "@/components/context-menu/ContextMenu";
import { getTOCContextMenuItems } from "@/components/context-menu/TOCContextMenu";
import { useTOCConfig } from "@/hooks/useActiveConfig";
import { useContextMenu } from "@/hooks/useContextMenu";
import { useFileStore } from "@/stores/fileStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { exportHtml } from "@/utils/export";
import { useVirtualizer } from "@tanstack/react-virtual";
import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

interface FloatingTOCItem {
  id: string;
  text: string;
  level: number;
  /** 虚拟列表模式下标题所在 block 的索引，用于精确计算当前高亮章节 */
  blockIndex?: number;
}

interface FloatingTOCProps {
  scrollContainerRef: React.RefObject<HTMLElement | null>;
  /** 外部注入的 TOC 列表（虚拟模式传解析器产出的 VirtualTocItem，保证展示与跳转同一份数据）；缺省用 store 的 tocItems */
  items?: readonly FloatingTOCItem[];
  onScrollToBlock: (blockIndex: number) => void;
}

const FloatingTOC: React.FC<FloatingTOCProps> = memo(
  ({ scrollContainerRef, items, onScrollToBlock }: FloatingTOCProps) => {
    const { t } = useTranslation();
    const tocConfig = useTOCConfig();
    const {
      itemHeight,
      viewportHeight,
      collapsedWidth,
      expandedWidth,
      animationDuration,
      lineFadeRate,
      minLineOpacity,
      inactiveOpacity,
      scrollOffset,
    } = tocConfig;

    const storeTocItems = useFileStore((s) => s.tocItems);
    const tocItems: readonly FloatingTOCItem[] = items ?? storeTocItems;

    const [isHovering, setIsHovering] = useState(false);
    const [highlightIndex, setHighlightIndex] = useState(0);

    // 固定目录（pin）：全局偏好，存 readingSettings，重载后保持、对所有文档生效
    const pinned = useSettingsStore((s) => s.readingSettings.pinToc);
    const updateReadingSettings = useSettingsStore((s) => s.updateReadingSettings);
    const togglePin = useCallback(() => {
      updateReadingSettings({ pinToc: !pinned });
    }, [updateReadingSettings, pinned]);

    // 展开态：hover 或已固定任一为真（固定后移开鼠标不收起）
    const expanded = isHovering || pinned;

    // 与左右停靠面板同一套节奏：进场快、退场慢。
    // 低性能档的 animationDuration 会低到 80ms，几乎看不出过渡，这里设下限。
    const expandMs = Math.max(animationDuration, 200);
    const collapseMs = Math.max(animationDuration, 320);
    const motionMs = expanded ? expandMs : collapseMs;
    const motionEase = "cubic-bezier(0.4, 0, 0.2, 1)";

    // 固定态按 Esc 取消固定
    useEffect(() => {
      if (!pinned) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          updateReadingSettings({ pinToc: false });
        }
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }, [pinned, updateReadingSettings]);

    const {
      menuState,
      menuRef,
      show: showContextMenu,
      hide: hideContextMenu,
      adjustPosition,
    } = useContextMenu();

    // 用 DOM 标题元素的实际 offsetTop 位置做精确匹配（替代不可靠的百分比映射）
    const headingPositionsRef = useRef<Map<string, number>>(new Map());
    // 避免同一高亮索引在连续滚动帧里反复触发 TOC 列表平滑滚动
    const lastSyncedTocIndexRef = useRef(-1);

    // 缓存当前 DOM 中可见标题的位置；避免逐个 tocItems 做 querySelector
    // 在数万标题的大文档里产生 O(N) 次 DOM 查询。
    const cacheHeadingPositions = useCallback(() => {
      const scrollEl = scrollContainerRef.current;
      if (!scrollEl) return;

      const map = new Map<string, number>();
      const containerRect = scrollEl.getBoundingClientRect();
      const elements = scrollEl.querySelectorAll<HTMLElement>("[data-toc-id]");
      elements.forEach((el) => {
        const id = el.getAttribute("data-toc-id");
        if (!id) return;
        const rect = el.getBoundingClientRect();
        map.set(id, rect.top - containerRect.top + scrollEl.scrollTop);
      });
      headingPositionsRef.current = map;
    }, [scrollContainerRef]);

    // 基于实际 DOM 位置计算当前活跃的 TOC 索引
    const computeActiveIndex = useCallback(
      (scrollEl: HTMLElement): number => {
        if (tocItems.length === 0) return -1;
        if (tocItems.length === 1) return 0;

        // 虚拟列表：用当前渲染窗口的 [data-index] 找到视口顶部所在 block，
        // 再按 blockIndex 二分 TOC。标题节点在虚拟滚动中会反复卸载，不能用一次性 offsetTop 缓存。
        if (tocItems[0]?.blockIndex !== undefined) {
          const containerTop = scrollEl.getBoundingClientRect().top;
          const renderedBlocks =
            scrollEl.querySelectorAll<HTMLElement>("[data-index]");
          let activeBlock = -1;
          let firstRendered = Number.POSITIVE_INFINITY;
          renderedBlocks.forEach((blockEl) => {
            const blockIndex = Number(blockEl.getAttribute("data-index"));
            if (!Number.isFinite(blockIndex)) return;
            if (blockIndex < firstRendered) firstRendered = blockIndex;
            const top = blockEl.getBoundingClientRect().top - containerTop;
            if (top <= 80) activeBlock = Math.max(activeBlock, blockIndex);
          });
          if (activeBlock < 0) {
            activeBlock = Number.isFinite(firstRendered) ? firstRendered : 0;
          }

          let low = 0;
          let high = tocItems.length - 1;
          let result = 0;
          while (low <= high) {
            const mid = (low + high) >> 1;
            const itemBlock = tocItems[mid].blockIndex ?? -1;
            if (itemBlock <= activeBlock) {
              result = mid;
              low = mid + 1;
            } else {
              high = mid - 1;
            }
          }
          return result;
        }

        const scrollTop = scrollEl.scrollTop;
        const positions = headingPositionsRef.current;

        // 非虚拟模式：如果有 DOM 位置缓存，用精确匹配。
        // 跳转落点会让标题停在视口顶部 scrollOffset 处，判断线需要加上 scrollOffset，
        // 否则会高亮到上一章节。
        if (positions.size > 0) {
          const activeLine = scrollTop + scrollOffset + 16;
          let bestIdx = 0;
          let bestTop = -1;
          for (let i = 0; i < tocItems.length; i++) {
            const id = tocItems[i].id;
            if (!id) continue;
            const top = positions.get(id);
            if (top !== undefined && top <= activeLine && top > bestTop) {
              bestTop = top;
              bestIdx = i;
            }
          }
          return bestIdx;
        }

        // fallback：纯百分比线性映射
        const sh = scrollEl.scrollHeight;
        const ch = scrollEl.clientHeight;
        if (sh <= ch) return 0;
        const scrollPercent = Math.min(1, Math.max(0, scrollTop / (sh - ch)));
        return Math.round(scrollPercent * (tocItems.length - 1));
      },
      [tocItems, scrollOffset],
    );

    // TOC 列表滚动容器 ref
    const tocListRef = useRef<HTMLDivElement>(null);
    const tocVirtualizer = useVirtualizer({
      count: tocItems.length,
      getScrollElement: () => tocListRef.current,
      estimateSize: () => itemHeight,
      overscan: 8,
    });

    // 统一滚动监听：同时更新高亮索引 + 同步 TOC 列表位置
    useEffect(() => {
      const scrollEl = scrollContainerRef.current;
      if (!scrollEl || tocItems.length === 0) return;

      // 虚拟列表的标题节点并不常驻 DOM，只对非虚拟模式建立 offsetTop 缓存
      if (tocItems[0]?.blockIndex === undefined) {
        cacheHeadingPositions();
      }

      let rafId: number | null = null;

      const handleScroll = () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          const idx = computeActiveIndex(scrollEl);
          setHighlightIndex((prev) => (prev === idx ? prev : idx));

          if (idx < 0 || isHovering) return;
          if (lastSyncedTocIndexRef.current === idx) return;
          lastSyncedTocIndexRef.current = idx;

          const tocList = tocListRef.current;
          if (!tocList) return;

          const itemCenter = idx * itemHeight + itemHeight / 2;
          const viewportCenter = viewportHeight / 2;
          let targetScrollTop = itemCenter - viewportCenter;

          const maxScrollTop = tocList.scrollHeight - tocList.clientHeight;
          targetScrollTop = Math.max(0, Math.min(targetScrollTop, maxScrollTop));

          tocList.scrollTo({ top: targetScrollTop, behavior: "smooth" });
        });
      };

      scrollEl.addEventListener("scroll", handleScroll, { passive: true });

      // 初始计算一次
      handleScroll();

      return () => {
        scrollEl.removeEventListener("scroll", handleScroll);
        if (rafId !== null) cancelAnimationFrame(rafId);
      };
    }, [
      scrollContainerRef,
      tocItems,
      itemHeight,
      viewportHeight,
      isHovering,
      computeActiveIndex,
      cacheHeadingPositions,
    ]);

    const navRef = useRef<HTMLElement>(null);

    // 点击跳转到对应 block
    const handleClick = useCallback(
      (e: React.MouseEvent | React.KeyboardEvent, item: FloatingTOCItem) => {
        e.preventDefault();
        e.stopPropagation();

        // 立即更新高亮到点击项（不等 scroll 回调，解决 hover 期间 scroll 被抑制的问题）
        const tocIdx = tocItems.indexOf(item);
        if (tocIdx >= 0) {
          setHighlightIndex(tocIdx);
          lastSyncedTocIndexRef.current = tocIdx;
        }

        // 直接传递 item，让 ReadingArea 决定如何处理
        onScrollToBlock(tocIdx);
      },
      [onScrollToBlock, tocItems],
    );

    const handleItemKeyDown = useCallback(
      (e: React.KeyboardEvent, item: FloatingTOCItem) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleClick(e, item);
        }
      },
      [handleClick],
    );

    const handleContextMenu = useCallback(
      (e: React.MouseEvent, item: FloatingTOCItem) => {
        e.preventDefault();

        const items = getTOCContextMenuItems({
          sectionId: item.id || "",
          sectionTitle: item.text,
          onCopySectionTitle: () => navigator.clipboard.writeText(item.text),
          onExportSectionHtml: () =>
            exportHtml({ sectionId: item.id }).catch(
              () => {},
            ),
        });

        showContextMenu(e, items);
      },
      [showContextMenu],
    );

    const getLineWidth = (level: number) => {
      if (level <= 1) return 22;
      if (level === 2) return 16;
      if (level === 3) return 11;
      return 7;
    };

    const getIndent = (level: number) => {
      if (level <= 1) return 2;
      if (level === 2) return 14;
      if (level === 3) return 26;
      return 38;
    };

    // 条件检查必须在所有 Hooks 调用之后。
    // 不依赖 scrollContainerRef.current：首次挂载时 ref 尚未赋值，若因此返回 null，
    // 当 tocItems 已在挂载前生成时没有任何状态变化再触发渲染，目录会一直不显示。
    if (tocItems.length === 0) return null;

    return (
      <>
        <nav
          ref={navRef}
          role="navigation"
          aria-label={t("toc.navigation")}
          // 注意：这里不用 Tailwind 的 `-translate-y-1/2`，
          // 而用内联 transform：原因是 @mermaid-js/mermaid-zenuml 插件
          // 会在加载时通过 vite-plugin-css-injected-by-js 注入一份
          // @zenuml/core 内置的 Tailwind v3 风格 CSS，其中含一条
          // 未分层的通用选择器 `*, ::before, ::after { --tw-translate-y: 0; }`，
          // 优先级高于主机 Tailwind v4 的 `@layer utilities` 工具类，
          // 会把 `--tw-translate-y` 重置为 0，导致 TOC 掉到右下角。
          className="fixed top-1/2 right-2 z-40"
          style={{ transform: "translateY(-50%)" }}
          onMouseEnter={() => setIsHovering(true)}
          onMouseLeave={() => {
            setIsHovering(false);
          }}
        >
          <div
            className="relative overflow-hidden rounded-lg"
            style={{
              width: expanded ? expandedWidth : collapsedWidth,
              height: viewportHeight,
              pointerEvents: "auto",
              background: expanded ? "var(--toc-hover-bg)" : "transparent",
              boxShadow: expanded ? "var(--toc-hover-shadow)" : "none",
              transition: `width ${motionMs}ms ${motionEase}, background ${motionMs}ms ease-out, box-shadow ${motionMs}ms ease-out`,
            }}
          >
            <div
              ref={tocListRef}
              className="absolute inset-0 overflow-y-auto scrollbar-hide"
              style={{
                paddingTop: expanded ? 26 : 0,
                transition: `padding-top ${motionMs}ms ease-out`,
              }}
            >
              <div
                style={{
                  height: `${tocVirtualizer.getTotalSize()}px`,
                  width: "100%",
                  position: "relative",
                }}
              >
                {tocVirtualizer.getVirtualItems().map((virtualItem) => {
                  const index = virtualItem.index;
                  const item = tocItems[index];
                  if (!item) return null;
                  const lineWidth = getLineWidth(item.level);
                  const indent = getIndent(item.level);
                  const isActive = index === highlightIndex;
                  const distance = Math.abs(index - highlightIndex);

                  const lineOpacity = isActive
                    ? 1
                    : expanded
                      ? 0.7
                      : Math.max(minLineOpacity, 0.5 - distance * lineFadeRate);

                  // BUG-075：指示线随主题品牌色（原 accent-cyan 只在部分主题与品牌色一致）
                  const lineColor = isActive
                    ? "var(--brand-primary)"
                    : "var(--toc-line-dim)";

                  const textOpacity = expanded
                    ? isActive
                      ? 1
                      : inactiveOpacity
                    : 0;

                  return (
                    <div
                      key={item.id || String(index)}
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        height: `${virtualItem.size}px`,
                        transform: `translateY(${virtualItem.start}px)`,
                      }}
                    >
                      <div
                        tabIndex={
                          index === (highlightIndex >= 0 ? highlightIndex : 0)
                            ? 0
                            : -1
                        }
                        role="link"
                        aria-label={item.text}
                        aria-current={isActive ? "true" : undefined}
                        onClick={(e) => handleClick(e, item)}
                        onKeyDown={(e) => handleItemKeyDown(e, item)}
                        onContextMenu={(e) => handleContextMenu(e, item)}
                        className="relative flex h-full cursor-pointer items-center overflow-hidden outline-none"
                        style={{
                          paddingLeft: indent,
                          paddingRight: 8,
                          opacity: expanded
                            ? 1
                            : Math.max(0.18, 1 - distance * 0.12),
                        }}
                      >
                        <div
                          className="shrink-0 rounded-full"
                          style={{
                            width: isActive
                              ? Math.max(28, lineWidth + 10)
                              : lineWidth,
                            height: isActive ? 3 : 2,
                            backgroundColor: lineColor,
                            opacity: expanded ? 0 : lineOpacity,
                            boxShadow: isActive
                              ? "0 0 8px var(--toc-line-glow)"
                              : "none",
                            transition:
                              "width 120ms ease-out, height 120ms ease-out, opacity 120ms ease-out, background-color 120ms ease-out",
                          }}
                        />

                        <span
                          className="ml-3 whitespace-nowrap overflow-hidden text-ellipsis text-sm"
                          style={{
                            maxWidth: 170,
                            color: isActive
                              ? "var(--toc-text-active)"
                              : "var(--toc-text-inactive)",
                            opacity: textOpacity,
                            visibility: expanded ? "visible" : "hidden",
                            transition: `opacity ${motionMs}ms ease-out, visibility 0s linear ${expanded ? 0 : motionMs}ms`,
                          }}
                        >
                          {item.text}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* 固定徽章：钉在面板右上角（relative 面板浮层），不随列表滚动，
                目录翻页也始终留在视野内；仅 expanded 时显示 */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePin();
              }}
              onMouseDown={(e) => e.stopPropagation()}
              aria-pressed={pinned}
              aria-label={pinned ? t("toc.unpin") : t("toc.pin")}
              data-hint={pinned ? t("toc.unpin") : t("toc.pin")}
              className="absolute right-1.5 top-1.5 z-20 flex h-[22px] w-[22px] items-center justify-center rounded-full outline-none transition-colors hover:bg-black/10 dark:hover:bg-white/10"
              style={{
                color: pinned ? "var(--brand-primary)" : "var(--text-muted)",
                opacity: expanded ? 1 : 0,
                visibility: expanded ? "visible" : "hidden",
                pointerEvents: expanded ? "auto" : "none",
                transition: `color 150ms ease-out, opacity ${motionMs}ms ease-out, visibility 0s linear ${expanded ? 0 : motionMs}ms`,
              }}
            >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill={pinned ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 17v5" />
                  <path d="M9 10.76V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v6.76l2 3.24H7l2-3.24z" />
                </svg>
              </button>
          </div>
        </nav>

        {menuState && menuState.visible && (
          <ContextMenu
            menuState={menuState}
            menuRef={menuRef}
            adjustPosition={adjustPosition}
            onClose={hideContextMenu}
          />
        )}
      </>
    );
  },
);

FloatingTOC.displayName = "FloatingTOC";

export default FloatingTOC;
