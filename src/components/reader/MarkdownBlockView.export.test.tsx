import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { MarkdownBlock } from "@/types/markdownBlock";
import MarkdownBlockView from "./MarkdownBlockView";

const heading: MarkdownBlock = {
  id: "heading-0",
  type: "heading",
  raw: "# 标题",
  startLine: 0,
  endLine: 0,
  headingLevel: 1,
};

describe("MarkdownBlockView export data-raw", () => {
  it("导出模式跳过普通块的 data-raw 编码副本", () => {
    const { container } = render(
      <MarkdownBlockView block={heading} hideDataRaw />,
    );
    expect(container.querySelector("[data-raw]")).toBeNull();
    expect(
      container.querySelector('[data-block-type="heading"]'),
    ).not.toBeNull();
  });

  it("阅读模式保留 data-raw 供快捷编辑定位", () => {
    const { container } = render(<MarkdownBlockView block={heading} />);
    expect(container.querySelector("[data-raw]")).not.toBeNull();
  });
});
