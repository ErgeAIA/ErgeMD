import React, { memo, useCallback, useEffect, useState } from "react";

interface ImageEditModalProps {
  imageSrc: string;
  imageAlt: string;
  onSave: (src: string, alt: string) => Promise<boolean> | boolean | void;
  onCancel: () => void;
}

const ImageEditModal: React.FC<ImageEditModalProps> = memo(
  ({ imageSrc, imageAlt, onSave, onCancel }) => {
    const [src, setSrc] = useState(imageSrc);
    const [alt, setAlt] = useState(imageAlt);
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
        const result = await onSave(src, alt);
        if (result === false) setSaving(false);
      } catch {
        setSaving(false);
      }
    }, [alt, onSave, saving, src]);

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
        aria-label="编辑图片"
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
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </div>
            <div className="edit-dialog-title" role="heading" aria-level={3}>
              编辑图片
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
              <label className="edit-dialog-label" htmlFor="image-edit-src">
                图片地址
              </label>
              <input
                id="image-edit-src"
                type="text"
                value={src}
                onChange={(e) => setSrc(e.target.value)}
                className="edit-dialog-input"
                placeholder="输入图片地址"
                autoFocus
              />
            </div>

            <div className="edit-dialog-field">
              <label className="edit-dialog-label" htmlFor="image-edit-alt">
                替代文本
              </label>
              <input
                id="image-edit-alt"
                type="text"
                value={alt}
                onChange={(e) => setAlt(e.target.value)}
                className="edit-dialog-input"
                placeholder="输入图片替代文本（可选）"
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

ImageEditModal.displayName = "ImageEditModal";

export default ImageEditModal;
