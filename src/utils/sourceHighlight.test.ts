import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  highlightDiagramSource,
  isDiagramLanguage,
} from "./sourceHighlight";

describe("sourceHighlight", () => {
  it("escapes html before rendering source", () => {
    expect(escapeHtml('<script a="1">&</script>')).toBe(
      "&lt;script a=\"1\"&gt;&amp;&lt;/script&gt;",
    );
    expect(highlightDiagramSource("graph TD\nA-->B<C", "mermaid")).toContain(
      "&lt;C",
    );
  });

  it("highlights mermaid keywords, arrows and comments", () => {
    const html = highlightDiagramSource(
      "graph TD\n  A --> B\n  %% note\n  click A\n",
      "mermaid",
    );
    expect(html).toContain('<span class="hljs-keyword">graph</span>');
    expect(html).toContain('<span class="hljs-title">--&gt;</span>');
    expect(html).toContain('<span class="hljs-comment">%% note</span>');
  });

  it("highlights plantuml directives, keywords and line comments", () => {
    const html = highlightDiagramSource(
      "@startuml\n' comment\nactor User\nUser -> App : ping\n@enduml",
      "plantuml",
    );
    expect(html).toContain(
      '<span class="hljs-keyword">@startuml</span>',
    );
    expect(html).toContain(
      '<span class="hljs-comment">\' comment</span>',
    );
    expect(html).toContain('<span class="hljs-keyword">actor</span>');
    expect(html).toContain('<span class="hljs-title">-&gt;</span>');
  });

  it("recognizes only diagram languages", () => {
    expect(isDiagramLanguage("Mermaid")).toBe(true);
    expect(isDiagramLanguage("plantuml")).toBe(true);
    expect(isDiagramLanguage("markdown")).toBe(false);
  });
});
