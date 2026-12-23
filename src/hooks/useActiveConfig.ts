import { useMemo } from "react";
import { useSettingsStore } from "@/stores/settingsStore";
import type { ReaderConfig } from "@/config/readerConfig";

/**
 * 获取当前活动配置的 Hook
 *
 * 该 Hook 会自动响应配置级别变化，返回当前级别的完整配置。
 * 必须同时订阅 autoEffectiveLevel：自动模式的初始判定与运行时降级都只改它，
 * 漏订阅会让 App / ReadingArea 拿到不同档位（例如 App 仍按 5000、阅读区按 15000），
 * 导致 TOC 缺失、滚动中切换渲染模式并重置位置。
 *
 * @returns 当前活动配置对象
 */
export function useActiveConfig(): ReaderConfig {
  const configLevel = useSettingsStore((state) => state.configLevel);
  const autoEffectiveLevel = useSettingsStore(
    (state) => state.autoEffectiveLevel,
  );
  const getActiveConfig = useSettingsStore((state) => state.getActiveConfig);
  return useMemo(
    () => getActiveConfig(),
    // configLevel / autoEffectiveLevel 变化都会改变 getActiveConfig 的结果
    [configLevel, autoEffectiveLevel, getActiveConfig],
  );
}

/**
 * 获取 TOC 配置的 Hook
 */
export function useTOCConfig() {
  const config = useActiveConfig();
  return config.toc;
}

/**
 * 获取交互配置的 Hook
 */
export function useInteractionConfig() {
  const config = useActiveConfig();
  return config.interaction;
}
