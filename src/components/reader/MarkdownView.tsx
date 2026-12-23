import { useQuickEdit } from "@/hooks/useQuickEdit";
import { useReaderStore } from "@/stores/readerStore";
import { useSettingsStore } from "@/stores/settingsStore";
import type { MarkdownBlock } from "@/types/markdownBlock";
import { parseMarkdownBlocks } from "@/utils/markdownBlocks";
import React, { memo, useMemo } from "react";
import MarkdownBlockView from "./MarkdownBlockView";

interface MarkdownViewProps {
  content: string;
}

const MarkdownView: React.FC<MarkdownViewProps> = ({ content }) => {
  const { startEdit } = useQuickEdit();
  const quickEditSignal = useReaderStore((s) => s.quickEditSignal);
  const exportMode = useReaderStore((s) => s.exportMode);
  const showLineNumbers = useSettingsStore(
    (s) => s.readingSettings.showLineNumbers,
  );

  // 监听右键菜单"编辑此段落"信号
  React.useEffect(() => {
    if (quickEditSignal > 0) {
      const target = useReaderStore.getState().contextMenuEditTarget;
      if (target) {
        startEdit(target);
      }
    }
  }, [quickEditSignal, startEdit]);

  const { blocks, referenceDefinitions } = useMemo(
    () => parseMarkdownBlocks(content),
    [content],
  );

  if (typeof content !== "string") return null;

  return (
    <div
      className="markdown-body"
      onDoubleClick={(e) => {
        const target = e.target as HTMLElement;
        if (
          target.closest(
            "code, pre, button, .mermaid, img, input, select, textarea",
          )
        )
          return;
        startEdit(target);
      }}
      style={
        {
          color: "var(--text-primary)",
          wordBreak: "break-word",
          overflowWrap: "break-word",
          "--katex-font-size": "1.15em",
        } as React.CSSProperties
      }
    >
      {blocks.map((block: MarkdownBlock, index: number) => {
        const view = (
          <MarkdownBlockView
            block={block}
            referenceDefinitions={referenceDefinitions}
            hideDataRaw={exportMode}
          />
        );
        if (
          !showLineNumbers ||
          exportMode ||
          block.type === "blank"
        ) {
          return <React.Fragment key={index}>{view}</React.Fragment>;
        }
        return (
          <div key={index} style={{ position: "relative" }}>
            <span className="markdown-line-number" aria-hidden="true">
              {block.startLine + 1}
            </span>
            {view}
          </div>
        );
      })}
    </div>
  );
};

MarkdownView.displayName = "MarkdownView";

export default memo(
  MarkdownView,
  (prev, next) => prev.content === next.content,
);
