import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  highlightCodeAsync,
  highlightCodeSyncIfCached,
} from "@/utils/highlightLoader";
import {
  escapeHtml,
  highlightDiagramSource,
  isDiagramLanguage,
} from "@/utils/sourceHighlight";

const LINE_HEIGHT = 22;
const FONT_SIZE = 13;
const PADDING_Y = 12;
const PADDING_X = 16;

interface SourceEditorProps {
  value: string;
  onChange: (value: string) => void;
  language: string;
  startLine?: number;
  minHeight?: number;
  maxHeight?: number;
  autoFocus?: boolean;
  focusEnd?: boolean;
  ariaLabel?: string;
  onSave?: () => void;
  onCancel?: () => void;
}

export function computeSourceEditorHeight(
  value: string,
  options: { minHeight?: number; maxHeight?: number } = {},
): number {
  const lines = Math.max(1, value.split("\n").length);
  const natural = lines * LINE_HEIGHT + PADDING_Y * 2;
  const minHeight = options.minHeight ?? 120;
  const maxHeight = options.maxHeight ?? 420;
  return Math.min(maxHeight, Math.max(minHeight, natural));
}

function getInitialHighlight(value: string, language: string): string {
  const normalized = language.toLowerCase();
  if (isDiagramLanguage(normalized)) {
    return highlightDiagramSource(value, normalized);
  }
  const cached = highlightCodeSyncIfCached(value, normalized);
  if (cached !== null) return cached;
  return escapeHtml(value);
}

const SourceEditor: React.FC<SourceEditorProps> = memo(
  ({
    value,
    onChange,
    language,
    startLine = 1,
    minHeight = 120,
    maxHeight = 420,
    autoFocus = false,
    focusEnd = true,
    ariaLabel,
    onSave,
    onCancel,
  }) => {
    const normalizedLanguage = language.toLowerCase();
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const highlightRef = useRef<HTMLDivElement>(null);
    const gutterRef = useRef<HTMLDivElement>(null);
    const [highlighted, setHighlighted] = useState(() =>
      getInitialHighlight(value, normalizedLanguage),
    );
    const [activeLine, setActiveLine] = useState(0);

    const lines = useMemo(() => {
      const count = Math.max(1, value.split("\n").length);
      return Array.from({ length: count }, (_, i) => i + 1);
    }, [value]);

    const height = computeSourceEditorHeight(value, { minHeight, maxHeight });
    const gutterWidth = Math.max(
      38,
      String(startLine + lines.length - 1).length * 8 + 22,
    );

    useEffect(() => {
      let cancelled = false;
      if (isDiagramLanguage(normalizedLanguage)) {
        setHighlighted(highlightDiagramSource(value, normalizedLanguage));
        return;
      }
      const cached = highlightCodeSyncIfCached(value, normalizedLanguage);
      if (cached !== null) {
        setHighlighted(cached);
        return;
      }
      setHighlighted(escapeHtml(value));
      highlightCodeAsync(value, normalizedLanguage)
        .then((html) => {
          if (!cancelled) setHighlighted(html);
        })
        .catch(() => {
          if (!cancelled) setHighlighted(escapeHtml(value));
        });
      return () => {
        cancelled = true;
      };
    }, [value, normalizedLanguage]);

    useEffect(() => {
      if (!autoFocus) return;
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus({ preventScroll: true });
      if (focusEnd) {
        const end = textarea.value.length;
        textarea.setSelectionRange(end, end);
        setActiveLine(textarea.value.slice(0, end).split("\n").length - 1);
      }
    }, [autoFocus, focusEnd]);

    const syncScroll = useCallback(
      (e: React.UIEvent<HTMLTextAreaElement>) => {
        const target = e.currentTarget;
        if (highlightRef.current) {
          highlightRef.current.scrollTop = target.scrollTop;
          highlightRef.current.scrollLeft = target.scrollLeft;
        }
        if (gutterRef.current) {
          gutterRef.current.scrollTop = target.scrollTop;
        }
      },
      [],
    );

    const updateActiveLine = useCallback(
      (target: HTMLTextAreaElement) => {
        const position = target.selectionStart ?? 0;
        setActiveLine(
          Math.min(
            lines.length - 1,
            target.value.slice(0, position).split("\n").length - 1,
          ),
        );
      },
      [lines.length],
    );

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onCancel?.();
          return;
        }
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          e.stopPropagation();
          onSave?.();
          return;
        }
        if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          const target = e.currentTarget;
          const start = target.selectionStart ?? 0;
          const end = target.selectionEnd ?? 0;
          const nextValue =
            target.value.slice(0, start) + "  " + target.value.slice(end);
          onChange(nextValue);
          requestAnimationFrame(() => {
            const textarea = textareaRef.current;
            if (!textarea) return;
            const caret = start + 2;
            textarea.setSelectionRange(caret, caret);
            updateActiveLine(textarea);
          });
        }
      },
      [onCancel, onSave, onChange, updateActiveLine],
    );

    const commonTextStyle: React.CSSProperties = {
      fontFamily: "var(--font-mono)",
      fontSize: `${FONT_SIZE}px`,
      lineHeight: `${LINE_HEIGHT}px`,
      letterSpacing: 0,
      tabSize: 2,
      whiteSpace: "pre",
      padding: `${PADDING_Y}px ${PADDING_X}px`,
      margin: 0,
      boxSizing: "border-box",
    };

    return (
      <div
        className="source-editor"
        data-language={normalizedLanguage}
        style={{
          background: "var(--bg-code, #16162A)",
          border: "1px solid var(--code-border, var(--divider))",
          borderRadius: "8px",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            height: `${height}px`,
            background: "var(--bg-code, #16162A)",
          }}
        >
          <div
            ref={gutterRef}
            aria-hidden="true"
            style={{
              flex: "0 0 auto",
              width: `${gutterWidth}px`,
              overflow: "hidden",
              padding: `${PADDING_Y}px 0`,
              background: "var(--bg-code, #16162A)",
              borderRight: "1px solid var(--divider)",
              color: "var(--text-muted)",
              fontFamily: "var(--font-mono)",
              fontSize: `${FONT_SIZE}px`,
              lineHeight: `${LINE_HEIGHT}px`,
              textAlign: "right",
              userSelect: "none",
            }}
          >
            {lines.map((lineNumber, index) => (
              <div
                key={lineNumber}
                style={{
                  height: `${LINE_HEIGHT}px`,
                  paddingRight: "10px",
                  color:
                    index === activeLine
                      ? "var(--accent-cyan)"
                      : "var(--text-muted)",
                  opacity: index === activeLine ? 0.95 : 0.55,
                }}
              >
                {startLine + index}
              </div>
            ))}
          </div>

          <div style={{ position: "relative", flex: "1 1 auto", minWidth: 0 }}>
            <div
              ref={highlightRef}
              aria-hidden="true"
              className="hljs"
              style={{
                ...commonTextStyle,
                position: "absolute",
                inset: 0,
                overflow: "hidden",
                pointerEvents: "none",
                color: "var(--text-primary)",
              }}
              dangerouslySetInnerHTML={{ __html: `${highlighted}\n` }}
            />
            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onScroll={syncScroll}
              onSelect={(e) => updateActiveLine(e.currentTarget)}
              onClick={(e) => updateActiveLine(e.currentTarget)}
              onKeyUp={(e) => updateActiveLine(e.currentTarget)}
              wrap="off"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label={ariaLabel}
              style={{
                ...commonTextStyle,
                position: "relative",
                display: "block",
                width: "100%",
                height: "100%",
                resize: "none",
                border: "none",
                outline: "none",
                background: "transparent",
                color: "transparent",
                caretColor: "var(--accent-cyan)",
                overflow: "auto",
              }}
            />
          </div>
        </div>
      </div>
    );
  },
);

SourceEditor.displayName = "SourceEditor";

export default SourceEditor;
