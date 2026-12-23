import { getCodeBlockContextMenuItems } from "@/components/context-menu/CodeBlockContextMenu";
import ContextMenu from "@/components/context-menu/ContextMenu";
import { useInteractionConfig } from "@/hooks/useActiveConfig";
import i18n from "@/i18n";
import { useContextMenu } from "@/hooks/useContextMenu";
import { useReaderStore } from "@/stores/readerStore";
import {
  highlightCodeAsync,
  highlightCodeSyncIfCached,
} from "@/utils/highlightLoader";
import { saveEditedBlockRaw } from "@/utils/blockEditSave";
import { replaceFencedCodeInRaw } from "@/utils/markdownSourceEdit";
import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import SourceEditor from "./SourceEditor";

interface CodeBlockProps {
  language: string;
  code: string;
  raw?: string;
  startLine?: number;
  endLine?: number;
}

const CodeBlock: React.FC<CodeBlockProps> = memo(
  ({ language, code, raw, startLine, endLine }) => {
    const interactionConfig = useInteractionConfig();
    const exportMode = useReaderStore((s) => s.exportMode);
    const [copied, setCopied] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [editCode, setEditCode] = useState(code);
    const [isHighlighted, setIsHighlighted] = useState(exportMode);
    const [highlightedCode, setHighlightedCode] = useState<string | null>(() =>
      highlightCodeSyncIfCached(code, language),
    );
    const codeRef = useRef<HTMLDivElement>(null);
    const {
      menuState,
      menuRef,
      show: showContextMenu,
      hide: hideContextMenu,
      adjustPosition,
    } = useContextMenu();

    useEffect(() => {
      // 导出模式：跳过 IntersectionObserver 懒渲染，立即高亮（离屏代码块也需上色）
      if (exportMode) {
        setIsHighlighted(true);
        return;
      }
      const el = codeRef.current;
      if (!el) return;

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              setIsHighlighted(true);
              observer.disconnect();
              break;
            }
          }
        },
        { rootMargin: "200px" },
      );

      observer.observe(el);
      return () => observer.disconnect();
    }, [exportMode]);

    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape" && !isSaving) {
          setIsEditing(false);
          setEditCode(code);
        }
      };

      if (isEditing) {
        document.addEventListener("keydown", handleKeyDown);
      }

      return () => {
        document.removeEventListener("keydown", handleKeyDown);
      };
    }, [code, isEditing, isSaving]);

    useEffect(() => {
      if (!isHighlighted) return;
      let cancelled = false;
      // 同一块在重渲染时先复用已加载/已缓存结果，避免闪烁
      setHighlightedCode(highlightCodeSyncIfCached(code, language));
      highlightCodeAsync(code, language)
        .then((html) => {
          if (!cancelled) setHighlightedCode(html);
        })
        .catch((err) => {
          if (!cancelled) {
            console.error("Failed to highlight code:", err);
          }
        });
      return () => {
        cancelled = true;
      };
    }, [isHighlighted, code, language]);

    const handleCopy = useCallback(async () => {
      try {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), interactionConfig.copyStateTimeoutMs);
      } catch (err) {
        console.error("Failed to copy code:", err);
        useReaderStore.getState().addToast({
          type: "error",
          message: "复制失败",
          duration: 2000,
        });
      }
    }, [code, interactionConfig.copyStateTimeoutMs]);

    const handleSaveEdit = useCallback(async (): Promise<void> => {
      if (!raw) {
        useReaderStore.getState().addToast({
          type: "warning",
          message: i18n.t("quickEdit.noMatch"),
        });
        return;
      }
      if (editCode === code) {
        setIsEditing(false);
        return;
      }

      const newRaw = replaceFencedCodeInRaw(raw, editCode);
      const result = await saveEditedBlockRaw({
        raw,
        newRaw,
        startLine,
        endLine,
      });
      const { addToast } = useReaderStore.getState();
      if (result === "saved") {
        setIsEditing(false);
        addToast({ type: "success", message: i18n.t("quickEdit.saveSuccess") });
        return;
      }
      if (result === "unchanged") {
        setIsEditing(false);
        return;
      }
      addToast({
        type: "error",
        message:
          result === "missing"
            ? i18n.t("quickEdit.filePathLost")
            : i18n.t("quickEdit.saveFailed"),
      });
    }, [code, editCode, endLine, raw, startLine]);

    const handleCancelEdit = useCallback(() => {
      if (isSaving) return;
      setIsEditing(false);
      setEditCode(code);
    }, [code, isSaving]);

    const requestSave = useCallback(() => {
      if (isSaving) return;
      setIsSaving(true);
      void handleSaveEdit().finally(() => setIsSaving(false));
    }, [handleSaveEdit, isSaving]);

    const handleContextMenu = useCallback(
      (e: React.MouseEvent) => {
        if (isEditing) return;
        e.preventDefault();
        const selection = window.getSelection();
        const hasSelection =
          selection !== null && selection.toString().length > 0;

        const items = getCodeBlockContextMenuItems({
          codeContent: code,
          hasSelection,
          onCopyCode: handleCopy,
          onCopySelection: () => {
            if (hasSelection) {
              navigator.clipboard.writeText(selection.toString());
            }
          },
          onEditCodeBlock: () => {
            setEditCode(code);
            setIsEditing(true);
          },
        });

        showContextMenu(e, items);
      },
      [code, handleCopy, isEditing, showContextMenu],
    );

    return (
      <>
        <div
          ref={codeRef}
          className="relative my-4 rounded-md overflow-hidden"
          style={{
            background: "var(--bg-code, #16162A)",
            border: "1px solid var(--code-border)",
          }}
          onContextMenu={handleContextMenu}
        >
          {/* 语言标签 — 左上角（内缩浮动，非贴边） */}
          {!isEditing && (
            <div
              className="absolute z-[1] select-none"
              style={{
                top: "6px",
                left: "8px",
                padding: "2px 10px",
                fontSize: "12px",
                lineHeight: 1.5,
                borderRadius: "6px",
                color: "var(--accent-orange, #FF8000)",
                background: "var(--code-label-bg)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              {language}
            </div>
          )}

          {/* 复制按钮 — 右上角悬浮图标 */}
          {!isEditing && (
            <button
              onClick={handleCopy}
              className="hover-btn-icon absolute top-1.5 right-2 z-[2] flex items-center justify-center w-7 h-7 rounded-sm border-none cursor-pointer bg-transparent p-0"
              style={{
                color: copied
                  ? "var(--accent-green, #00FF64)"
                  : "var(--text-muted, #50505A)",
                opacity: 0.6,
                transition: "color 150ms ease-out",
              }}
              aria-label={
                copied ? i18n.t("reader.copied") : i18n.t("reader.copyCode")
              }
              data-hint={
                copied ? i18n.t("reader.copied") : i18n.t("reader.copyCode")
              }
            >
              {copied ? (
                <svg
                  aria-hidden="true"
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <path
                    d="M11 3.5L5.5 9L3 6.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <svg
                  aria-hidden="true"
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                >
                  <rect x="5" y="5" width="7" height="7" rx="1.5" />
                  <path
                    d="M9 5V3.5A1.5 1.5 0 007.5 2h-4A1.5 1.5 0 002 3.5v4A1.5 1.5 0 003.5 9H5"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </button>
          )}

          {/* 代码内容 / 编辑模式 */}
          {isEditing ? (
            <div>
              <div
                className="editor-toolbar"
                style={{ cursor: "default" }}
                onContextMenu={(e) => e.stopPropagation()}
              >
                <span className="editor-badge">{language || "text"}</span>
                <span
                  className={`editor-status${editCode !== code ? " editor-status-dirty" : ""}`}
                >
                  {editCode !== code
                    ? `● ${i18n.t("quickEdit.unsaved")}`
                    : i18n.t("quickEdit.synced")}
                </span>
                <span className="editor-toolbar-hint">
                  Ctrl+Enter / Esc
                </span>
                <button
                  type="button"
                  className="editor-action-btn editor-action-btn-secondary"
                  onClick={handleCancelEdit}
                  disabled={isSaving}
                >
                  {i18n.t("common.cancel")}
                </button>
                <button
                  type="button"
                  className="editor-action-btn editor-action-btn-primary"
                  onClick={requestSave}
                  disabled={isSaving}
                >
                  {i18n.t("common.save")}
                </button>
              </div>
              <div style={{ padding: "10px 12px" }}>
                <SourceEditor
                  value={editCode}
                  onChange={setEditCode}
                  language={language || "plaintext"}
                  startLine={typeof startLine === "number" ? startLine + 2 : 1}
                  minHeight={160}
                  maxHeight={420}
                  autoFocus
                  ariaLabel="Code editor"
                  onSave={requestSave}
                  onCancel={handleCancelEdit}
                />
              </div>
            </div>
          ) : (
            <pre
              className="overflow-x-auto px-4 pt-8 pb-4 m-0 [scrollbar-width:thin]"
              style={{ fontSize: "0.9em" }}
            >
              {highlightedCode !== null ? (
                <code
                  className="hljs"
                  style={{
                    fontFamily: "var(--font-mono)",
                    lineHeight: 1.6,
                  }}
                  dangerouslySetInnerHTML={{ __html: highlightedCode }}
                />
              ) : (
                <code
                  className="hljs"
                  style={{
                    fontFamily: "var(--font-mono)",
                    lineHeight: 1.6,
                  }}
                >
                  {code}
                </code>
              )}
            </pre>
          )}
        </div>

        {/* 右键菜单 */}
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

CodeBlock.displayName = "CodeBlock";

export default CodeBlock;
