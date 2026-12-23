import { describe, expect, it } from "vitest";
import {
  replaceFencedCodeInRaw,
  replaceImageInRaw,
  replaceLinkInRaw,
} from "./markdownSourceEdit";

describe("markdownSourceEdit", () => {
  it("replaces link text and href while preserving markdown title", () => {
    expect(
      replaceLinkInRaw(
        "See [docs](https://old.example \"Docs\") for details.",
        "docs",
        "https://old.example",
        "manual",
        "https://new.example",
      ),
    ).toBe('See [manual](https://new.example "Docs") for details.');
  });

  it("replaces image alt and src including optional title", () => {
    expect(
      replaceImageInRaw(
        '![old](images/a.png "Title")',
        "old",
        "images/a.png",
        "new alt",
        "images/b.png",
      ),
    ).toBe('![new alt](images/b.png "Title")');
  });

  it("replaces content inside a fenced code block only", () => {
    const raw = "```ts\nconst a = 1;\n```";
    expect(replaceFencedCodeInRaw(raw, "const a = 2;\nconsole.log(a);")).toBe(
      "```ts\nconst a = 2;\nconsole.log(a);\n```",
    );
  });

  it("keeps raw unchanged when no replaceable token exists", () => {
    expect(replaceLinkInRaw("plain text", "x", "y", "a", "b")).toBe(
      "plain text",
    );
    expect(replaceImageInRaw("plain text", "x", "y", "a", "b")).toBe(
      "plain text",
    );
  });
});
