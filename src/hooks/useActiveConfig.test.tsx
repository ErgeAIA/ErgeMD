import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { PresetConfigs } from "@/config/readerConfig";
import { useSettingsStore } from "@/stores/settingsStore";
import { useActiveConfig } from "./useActiveConfig";

describe("useActiveConfig", () => {
  beforeEach(() => {
    useSettingsStore.setState({
      configLevel: "auto",
      autoEffectiveLevel: "medium",
    });
  });

  it("reacts to autoEffectiveLevel changes and runtime downgrades", () => {
    const { result } = renderHook(() => useActiveConfig());
    expect(result.current.performance.virtualOverscan).toBe(
      PresetConfigs.medium.performance.virtualOverscan,
    );

    act(() => {
      useSettingsStore.getState().setAutoEffectiveLevel("high");
    });
    expect(result.current.performance.virtualOverscan).toBe(
      PresetConfigs.high.performance.virtualOverscan,
    );

    act(() => {
      useSettingsStore.getState().downgradeAutoLevel();
    });
    expect(result.current.performance.virtualOverscan).toBe(
      PresetConfigs.medium.performance.virtualOverscan,
    );
  });

  it("keeps one virtual threshold across levels to avoid mid-scroll view flips", () => {
    const thresholds = (
      ["low", "medium", "high"] as const
    ).map((level) => PresetConfigs[level].performance.virtualThreshold);
    expect(new Set(thresholds).size).toBe(1);
    expect(thresholds[0]).toBe(2000);
  });
});
