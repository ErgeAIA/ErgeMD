/**
 * Stub interfaces for the shortcuts consistency test (T2 of the agent-text ablation).
 * This is a provided fixture: replicate authors must import it, not re-implement it.
 */

export interface ShortcutStubItem {
  id: string;
  keys: string;
}

export interface ShortcutStubGroup {
  id: string;
  items: ShortcutStubItem[];
}

/**
 * Keys that are intentionally excluded from automated matching because they are
 * browser-native or wheel-based rather than discrete KeyboardEvent combinations:
 * - "Ctrl+滚轮" and "Shift+滚轮" (wheel gestures)
 * - "F11" (browser fullscreen, registered separately)
 */
export const STUB_EXCLUDED_KEYS = ["Ctrl+滚轮", "Shift+滚轮", "F11"];

export function parseStubKeys(keys: string): {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
} {
  const parts = keys.split("+").map((part) => part.trim());
  const key = parts[parts.length - 1];
  return {
    ctrl: parts.includes("Ctrl"),
    shift: parts.includes("Shift"),
    alt: parts.includes("Alt"),
    key,
  };
}
