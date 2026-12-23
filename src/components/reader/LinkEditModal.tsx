import React, { memo, useCallback, useEffect, useState } from "react";

interface LinkEditModalProps {
  linkText: string;
  linkHref: string;
  onSave: (text: string, href: string) => Promise<boolean> | boolean | void;
  onCancel: () => void;
}

const LinkEditModal: React.FC<LinkEditModalProps> = memo(
  ({ linkText, linkHref, onSave, onCancel }) => {
    const [text, setText] = useState(linkText);
    const [href, setHref] = useState(linkHref);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape" && !saving) {
          e.preventDefault();
          onCancel();
        }
      };
      document.addEventListener("keydown", handleKeyDown);
      return () => document.removeEventListener("keydown", handleKeyDown);
    }, [onCancel, saving]);

    const handleSave = useCallback(async () => {
      if (saving) return;
      setSaving(true);
      try {
        const result = await onSave(text, href);
        if (result === false) setSaving(false);
      } catch {
        setSaving(false);
      }
    }, [href, onSave, saving, text]);

    const handleOverlayClick = useCallback(
      (e: React.MouseEvent) => {
        if (e.target === e.currentTarget && !saving) {
          onCancel();
        }
      },
      [onCancel, saving],
    );

    return (
      <div
        className="edit-dialog-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="编辑链接"
        onClick={handleOverlayClick}
      >
        <div className="edit-dialog" onClick={(e) => e.stopPropagation()}>
          <div className="edit-dialog-header">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 32,
                height: 32,
                flexShrink: 0,
                borderRadius: 8,
                background: "var(--hover-bg-subtle)",
                color: "var(--accent-cyan)",
              }}
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
            </div>
            <div className="edit-dialog-title" role="heading" aria-level={3}>
              编辑链接
            </div>
            <button
              type="button"
              className="editor-icon-btn"
              onClick={onCancel}
              disabled={saving}
              aria-label="关闭"
              data-hint="关闭"
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div className="edit-dialog-body">
            <div className="edit-dialog-field">
              <label className="edit-dialog-label" htmlFor="link-edit-text">
                链接文本
              </label>
              <input
                id="link-edit-text"
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="edit-dialog-input"
                placeholder="输入链接显示文本"
                autoFocus
              />
            </div>

            <div className="edit-dialog-field">
              <label className="edit-dialog-label" htmlFor="link-edit-href">
                链接地址
              </label>
              <input
                id="link-edit-href"
                type="text"
                value={href}
                onChange={(e) => setHref(e.target.value)}
                className="edit-dialog-input"
                placeholder="输入链接地址"
              />
            </div>
          </div>

          <div className="edit-dialog-footer">
            <button
              type="button"
              className="editor-action-btn editor-action-btn-secondary"
              onClick={onCancel}
              disabled={saving}
            >
              取消
            </button>
            <button
              type="button"
              className="editor-action-btn editor-action-btn-primary"
              onClick={() => void handleSave()}
              disabled={saving}
            >
              {saving ? "保存中..." : "保存"}
            </button>
          </div>
        </div>
      </div>
    );
  },
);

LinkEditModal.displayName = "LinkEditModal";

export default LinkEditModal;
