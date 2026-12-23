import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useReaderStore } from "@/stores/readerStore";
import SourceEditor, { computeSourceEditorHeight } from "./SourceEditor";

interface QuickEditProps {
  text: string;
  originalText: string;
  targetElement: HTMLElement;
  onSave: () => void;
  onCancel: () => void;
  onUpdate: (text: string) => void;
}

const QuickEdit: React.FC<QuickEditProps> = memo(
  ({ text, originalText, targetElement, onSave, onCancel, onUpdate }) => {
    const { t } = useTranslation();
    const lineRange = useReaderStore((s) => s.quickEditLineRange);
    const containerRef = useRef<HTMLDivElement>(null);
    const textRef = useRef(text);
    textRef.current = text;
    const [position, setPosition] = useState({
      top: 16,
      left: 16,
      width: 420,
      maxEditorHeight: 360,
    });

    useEffect(() => {
      const updatePosition = () => {
        if (!targetElement.isConnected) return;

        const rect = targetElement.getBoundingClientRect();
        const windowWidth = window.innerWidth;
        const windowHeight = window.innerHeight;
        const width = Math.min(Math.max(rect.width, 360), windowWidth - 32);
        const left = Math.max(
          16,
          Math.min(rect.left, windowWidth - width - 16),
        );
        const estimatedHeight =
          computeSourceEditorHeight(textRef.current, {
            minHeight: 140,
            maxHeight: 460,
          }) + 92;
        const top = Math.max(
          16,
          Math.min(rect.top, windowHeight - estimatedHeight - 16),
        );
        const maxEditorHeight = Math.max(
          140,
          Math.min(460, windowHeight - top - 104),
        );

        setPosition({ top, left, width, maxEditorHeight });
      };

      updatePosition();
      window.addEventListener("resize", updatePosition);
      return () => window.removeEventListener("resize", updatePosition);
    }, [targetElement]);

    useEffect(() => {
      const handleClickOutside = (e: MouseEvent) => {
        if (
          containerRef.current &&
          !containerRef.current.contains(e.target as Node)
        ) {
          onCancel();
        }
      };
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }, [onCancel]);

    const handleSave = useCallback(() => {
      onSave();
    }, [onSave]);

    const handleCancel = useCallback(() => {
      onCancel();
    }, [onCancel]);

    const dirty = text !== originalText;
    const currentEndLine = lineRange
      ? lineRange.startLine + Math.max(1, text.split("\n").length)
      : 0;

    return (
      <div
        ref={containerRef}
        style={{
          position: "fixed",
          top: position.top,
          left: position.left,
          width: position.width,
          zIndex: 999999,
          background: "var(--bg-code, #16162A)",
          border: "1px solid var(--code-border, var(--divider))",
          borderRadius: "8px",
          boxShadow: "0 12px 36px var(--shadow-popup)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: "8px 12px",
            borderBottom: "1px solid var(--divider)",
          }}
        >
          <span
            style={{
              padding: "2px 8px",
              borderRadius: "4px",
              background: "var(--hover-bg-subtle)",
              color: "var(--accent-cyan)",
              fontSize: "11px",
              fontWeight: 600,
            }}
          >
            Markdown
          </span>
          {lineRange && (
            <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
              L{lineRange.startLine + 1}–{currentEndLine}
            </span>
          )}
          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
            {dirty ? t("quickEdit.unsaved") : t("quickEdit.synced")}
          </span>
          <span
            style={{
              marginLeft: "auto",
              fontSize: "11px",
              color: "var(--text-muted)",
            }}
          >
            Ctrl+Enter / Esc
          </span>
        </div>

        <div style={{ padding: "8px" }}>
          <SourceEditor
            value={text}
            onChange={onUpdate}
            language="markdown"
            startLine={lineRange ? lineRange.startLine + 1 : 1}
            minHeight={140}
            maxHeight={position.maxEditorHeight}
            autoFocus
            ariaLabel="Markdown source editor"
            onSave={handleSave}
            onCancel={handleCancel}
          />
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: "8px",
            padding: "8px 12px",
            borderTop: "1px solid var(--divider)",
          }}
        >
          <button
            onClick={handleCancel}
            className="rounded text-sm border-none cursor-pointer"
            style={{
              background: "var(--hover-bg)",
              color: "var(--text-secondary)",
              padding: "5px 12px",
            }}
          >
            {t("common.cancel")}
          </button>
          <button
            onClick={handleSave}
            className="rounded text-sm border-none cursor-pointer"
            style={{
              background: "var(--accent-cyan)",
              color: "var(--bg-page)",
              padding: "5px 12px",
            }}
          >
            {t("common.save")}
          </button>
        </div>
      </div>
    );
  },
);

QuickEdit.displayName = "QuickEdit";

export default QuickEdit;
