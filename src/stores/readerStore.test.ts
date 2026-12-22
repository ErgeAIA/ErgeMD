import { beforeEach, describe, expect, it } from "vitest";
import { useReaderStore } from "./readerStore";

describe("readerStore per-path document bindings", () => {
  beforeEach(() => {
    useReaderStore.setState({
      scrollToBlockIndexByPath: {},
      scrollToLineByPath: {},
      pagedExportPreparers: {},
    });
  });

  it("keeps resident tabs from overwriting each other's callbacks", () => {
    const blockA = () => {};
    const blockB = () => {};
    const lineA = async () => null;
    const lineB = async () => null;
    const exportA = async () => {};
    const exportB = async () => {};
    const store = useReaderStore.getState();

    store.setScrollToBlockIndex("/a.md", blockA);
    store.setScrollToBlockIndex("/b.md", blockB);
    store.setScrollToLine("/a.md", lineA);
    store.setScrollToLine("/b.md", lineB);
    store.setPagedExportPreparer("/a.md", exportA);
    store.setPagedExportPreparer("/b.md", exportB);

    const state = useReaderStore.getState();
    expect(state.scrollToBlockIndexByPath["/a.md"]).toBe(blockA);
    expect(state.scrollToBlockIndexByPath["/b.md"]).toBe(blockB);
    expect(state.scrollToLineByPath["/a.md"]).toBe(lineA);
    expect(state.pagedExportPreparers["/a.md"]).toBe(exportA);

    state.setScrollToLine("/a.md", null);
    state.setPagedExportPreparer("/b.md", null);
    expect(useReaderStore.getState().scrollToLineByPath["/a.md"]).toBeUndefined();
    expect(useReaderStore.getState().scrollToLineByPath["/b.md"]).toBe(lineB);
    expect(useReaderStore.getState().pagedExportPreparers["/b.md"]).toBeUndefined();
    expect(useReaderStore.getState().pagedExportPreparers["/a.md"]).toBe(exportA);
  });
});
