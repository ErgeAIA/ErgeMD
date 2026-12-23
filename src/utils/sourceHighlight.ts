/**
 * 轻量源码高亮工具。
 *
 * Markdown 与常见代码语言复用 highlight.js；Mermaid / PlantUML 没有内置语法包，
 * 这里用最小规则做行内标记，避免编辑态退化成单色纯文本。
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function keywordAlternation(words: string[]): string {
  return words
    .slice()
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
}

const MERMAID_KEYWORDS = keywordAlternation([
  "flowchart",
  "sequenceDiagram",
  "classDiagram",
  "stateDiagram-v2",
  "stateDiagram",
  "erDiagram",
  "requirementDiagram",
  "C4Context",
  "quadrantChart",
  "sankey-beta",
  "xychart-beta",
  "gitGraph",
  "graph",
  "gantt",
  "journey",
  "mindmap",
  "timeline",
  "subgraph",
  "direction",
  "participant",
  "autonumber",
  "activate",
  "deactivate",
  "classDef",
  "linkStyle",
  "accTitle",
  "accDescr",
  "participant",
  "section",
  "choice",
  "critical",
  "style",
  "actor",
  "branch",
  "commit",
  "title",
  "click",
  "end",
  "alt",
  "else",
  "loop",
  "note",
  "rect",
  "fork",
  "join",
  "over",
  "par",
  "and",
  "opt",
  "state",
  "class",
  "call",
  "href",
]);

const PLANTUML_KEYWORDS = keywordAlternation([
  "participant",
  "boundary",
  "collections",
  "rectangle",
  "interface",
  "component",
  "namespace",
  "partition",
  "database",
  "skinparam",
  "caption",
  "artifact",
  "abstract",
  "storage",
  "usecase",
  "include",
  "together",
  "backward",
  "elseif",
  "endwhile",
  "legend",
  "return",
  "repeat",
  "package",
  "control",
  "cloud",
  "folder",
  "circle",
  "entity",
  "enum",
  "frame",
  "title",
  "actor",
  "queue",
  "start",
  "endif",
  "while",
  "then",
  "fork",
  "note",
  "card",
  "hide",
  "show",
  "stop",
  "else",
  "if",
  "as",
  "is",
  "of",
  "end",
]);

const MERMAID_PATTERN = new RegExp(
  `(%%[^\\n]*)|("(?:[^"\\\\]|\\\\.)*")|(\\b(?:${MERMAID_KEYWORDS})\\b)|(<-->|<==>|<--|-->|---|==>|->>|-->>|-\\.->|\\.\\.>|--[ox]|->)|(\\b\\d+(?:\\.\\d+)?\\b)`,
  "gm",
);

const PLANTUML_PATTERN = new RegExp(
  `((?:^[ \\t]*'[^\\n]*)|\\/'.*?'\\/)|("(?:[^"\\\\]|\\\\.)*")|(@(?:start|end)\\w+|![a-zA-Z]+|\\b(?:${PLANTUML_KEYWORDS})\\b)|(<-->|<==>|-->|---|=>|\\.\\.>|\\.\\.\\|>|--\\|>|-\\|>|->|<-|\\.\\.)|(\\b\\d+(?:\\.\\d+)?\\b)`,
  "gm",
);

const TOKEN_CLASSES = [
  "",
  "hljs-comment",
  "hljs-string",
  "hljs-keyword",
  "hljs-title",
  "hljs-number",
];

export function isDiagramLanguage(language: string): boolean {
  const normalized = language.toLowerCase();
  return normalized === "mermaid" || normalized === "plantuml";
}

export function highlightDiagramSource(
  code: string,
  language: string,
): string {
  const pattern =
    language.toLowerCase() === "plantuml"
      ? PLANTUML_PATTERN
      : MERMAID_PATTERN;
  pattern.lastIndex = 0;
  let result = "";
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(code)) !== null) {
    if (match[0].length === 0) {
      pattern.lastIndex += 1;
      continue;
    }
    result += escapeHtml(code.slice(lastIndex, match.index));
    let cls = "";
    for (let i = 1; i < TOKEN_CLASSES.length; i += 1) {
      if (match[i] !== undefined) {
        cls = TOKEN_CLASSES[i];
        break;
      }
    }
    result += `<span class="${cls}">${escapeHtml(match[0])}</span>`;
    lastIndex = match.index + match[0].length;
  }
  result += escapeHtml(code.slice(lastIndex));
  return result;
}
