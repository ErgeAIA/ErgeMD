import { useIpcActions } from "@/hooks/useIpcActions";
import { useFileStore } from "@/stores/fileStore";
import { useReaderStore } from "@/stores/readerStore";
import { useDocumentStore } from "@/stores/documentStore";
import { replaceSessionLines } from "@/utils/documentSession";
import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { encodeBlockDataRaw, replaceLinesByRange } from "@/utils/quickEditLines";
import PlantUMLDiagram from "./PlantUMLDiagram";
import SourceEditor from "./SourceEditor";

interface LazyPlantUMLBlockProps {
  code: string;
  raw?: string;
  startLine?: number;
  endLine?: number;
}

const activePlantUMLEditRef = { current: "" as string };

let plantumlIdCounter = 0;

const LazyPlantUMLBlock: React.FC<LazyPlantUMLBlockProps> = memo(
  ({ code, raw, startLine, endLine }) => {
    const { t } = useTranslation();
    const [isEditing, setIsEditing] = useState(false);
    const [editCode, setEditCode] = useState(code);
    const [showWarning, setShowWarning] = useState(false);

    const containerRef = useRef<HTMLDivElement>(null);
    const blockId = useRef(`plantuml-${++plantumlIdCounter}`);

    const isOwner = activePlantUMLEditRef.current === blockId.current;
    const hasUnsaved = editCode !== code;

    useEffect(() => {
      if (isEditing && !isOwner) {
        setIsEditing(false);
        setShowWarning(false);
      }
    }, [isEditing, isOwner]);

    const cleanup = useCallback(() => {
      setIsEditing(false);
      setShowWarning(false);
      activePlantUMLEditRef.current = "";
    }, []);

    const handleEditRequest = useCallback(() => {
      activePlantUMLEditRef.current = blockId.current;
      setEditCode(code);
      setIsEditing(true);
    }, [code]);

    const { writeTextFile } = useIpcActions();
    const handleSave = useCallback(async () => {
      const { currentFilePath, currentContent, updateContent } =
        useFileStore.getState();
      const { addToast } = useReaderStore.getState();

      if (!currentFilePath || !raw) {
        addToast({
          type: "error",
          message: t("quickEdit.filePathLost"),
        });
        cleanup();
        return;
      }

      if (editCode === code) {
        cleanup();
        return;
      }

      try {
        const codeLines = raw.split("\n");
        const firstLine = codeLines[0];
        const lastLine = codeLines[codeLines.length - 1];
        const newRaw = `${firstLine}\n${editCode}\n${lastLine}`;

        // 大文档会话模式：由 Rust 按行范围替换并写盘，不构造整篇字符串
        const session = useDocumentStore.getState().sessions[currentFilePath];
        if (session) {
          if (typeof startLine === "number" && typeof endLine === "number") {
            await replaceSessionLines(currentFilePath, startLine, endLine, newRaw);
            addToast({ type: "success", message: t("quickEdit.saveSuccess") });
          } else {
            addToast({ type: "error", message: t("quickEdit.saveFailed") });
          }
          cleanup();
          return;
        }

        // 优先按行号精确定位（处理 plantuml fence 周围可能被规范化的问题）
        let newContent: string;
        if (
          typeof startLine === "number" &&
          typeof endLine === "number"
        ) {
          newContent = replaceLinesByRange(
            currentContent,
            { startLine, endLine },
            newRaw,
          );
        } else {
          newContent = currentContent.replace(raw, newRaw);
        }

        if (newContent === currentContent) {
          addToast({
            type: "warning",
            message: t("quickEdit.noMatch"),
          });
          cleanup();
          return;
        }

        await writeTextFile(currentFilePath, newContent);

        updateContent(newContent);
        addToast({
          type: "success",
          message: t("quickEdit.saveSuccess"),
        });
      } catch (error) {
        console.error("Save failed:", error);
        addToast({
          type: "error",
          message: t("quickEdit.saveFailed"),
        });
      }

      cleanup();
    }, [cleanup, code, editCode, raw, startLine, endLine, writeTextFile]);

    const handleCancel = useCallback(() => {
      cleanup();
    }, [cleanup]);

    const handleWarnConfirm = useCallback(() => {
      cleanup();
    }, [cleanup]);

    const handleWarnCancel = useCallback(() => {
      setShowWarning(false);
    }, []);

    useEffect(() => {
      if (!isEditing || showWarning) return;
      const onKey = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest("textarea")) return;
        if (e.key === "Escape") {
          e.stopPropagation();
          cleanup();
        } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.stopPropagation();
          e.preventDefault();
          handleSave();
        }
      };
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    }, [isEditing, showWarning, cleanup, handleSave]);

    useEffect(() => {
      return () => {
        if (activePlantUMLEditRef.current === blockId.current) {
          activePlantUMLEditRef.current = "";
        }
      };
    }, []);

    const warningModal = showWarning ? (
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center"
        style={{ background: "rgba(0,0,0,0.6)" }}
        onClick={handleWarnCancel}
      >
        <div
          className="rounded-lg p-6 max-w-sm w-full"
          style={{
            background: "var(--bg-secondary)",
            border: "1px solid var(--divider)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <p
            className="text-base font-medium mb-4"
            style={{ color: "var(--text-primary)" }}
          >
            {t("quickEdit.unsavedWarning")}
          </p>
          <div className="flex justify-end gap-3">
            <button
              onClick={handleWarnCancel}
              className="px-4 py-2 rounded text-sm border-none cursor-pointer"
              style={{
                background: "var(--hover-bg)",
                color: "var(--text-secondary)",
              }}
            >
              {t("common.cancel")}
            </button>
            <button
              onClick={handleWarnConfirm}
              className="px-4 py-2 rounded text-sm border-none cursor-pointer"
              style={{
                background: "var(--accent-red, #ff6b6b)",
                color: "#fff",
              }}
            >
              {t("common.confirm")}
            </button>
          </div>
        </div>
      </div>
    ) : null;

    if (isEditing) {
      return (
        <>
          {warningModal}
          <div
            ref={containerRef}
            style={{
              background: "var(--bg-code, #16162A)",
              border: "1px solid var(--code-border)",
              borderRadius: 8,
              maxHeight: "min(86vh, 960px)",
              overflow: "auto",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              className="editor-toolbar"
              style={{
                position: "sticky",
                top: 0,
                zIndex: 1,
                background: "var(--bg-code, #16162A)",
              }}
            >
              <span className="editor-badge">PlantUML</span>
              <span
                className={`editor-status${hasUnsaved ? " editor-status-dirty" : ""}`}
              >
                {hasUnsaved
                  ? `● ${t("quickEdit.unsaved")}`
                  : t("quickEdit.synced")}
              </span>
              <span className="editor-toolbar-hint">Ctrl+Enter / Esc</span>
              <button
                type="button"
                onClick={handleCancel}
                className="editor-action-btn editor-action-btn-secondary"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="editor-action-btn editor-action-btn-primary"
              >
                {t("common.save")}
              </button>
            </div>
            <div style={{ padding: "10px 12px", flexShrink: 0 }}>
              <SourceEditor
                value={editCode}
                onChange={setEditCode}
                language="plantuml"
                startLine={
                  typeof startLine === "number" ? startLine + 2 : 1
                }
                minHeight={140}
                maxHeight={380}
                autoFocus
                ariaLabel="PlantUML source editor"
                onSave={handleSave}
                onCancel={cleanup}
              />
            </div>
            <div
              style={{
                padding: "10px 12px 14px",
                borderTop: "1px solid var(--divider)",
                maxWidth: "100%",
                minWidth: 0,
                flexShrink: 0,
                overflowX: "auto",
              }}
            >
              <div
                style={{
                  marginBottom: 8,
                  fontSize: 12,
                  lineHeight: 1.4,
                  color: "var(--text-muted)",
                }}
              >
                {t("reader.preview")}
              </div>
              <PlantUMLDiagram chart={editCode} hideHint />
            </div>
          </div>
        </>
      );
    }

    return (
      <div
        ref={containerRef}
        className="my-4"
        data-block-type="plantuml"
        data-raw={encodeBlockDataRaw(raw ?? code, startLine, endLine)}
      >
        <PlantUMLDiagram chart={code} onEdit={handleEditRequest} />
      </div>
    );
  },
);

LazyPlantUMLBlock.displayName = "LazyPlantUMLBlock";

export default LazyPlantUMLBlock;
