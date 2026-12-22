import {
  DefaultReaderConfig,
  type ReaderPerformanceConfig,
} from "@/config/readerConfig";
import type { MarkdownBlock, VirtualTocItem } from "@/types/markdownBlock";
import GithubSlugger from "github-slugger";

// ── 最近一次结果缓存 ──────────────────────────────────

interface ParsedBlocks {
  blocks: MarkdownBlock[];
  tocItems: VirtualTocItem[];
  referenceDefinitions: string;
}

/** 分块解析的按需行来源：内存数组或 Rust 分页行窗口均可实现 */
interface ChunkLineSource {
  lineCount: number;
  lineAt(index: number): string | undefined;
  sliceLines(start: number, endExclusive: number): string[];
}

function arrayLineSource(lines: string[]): ChunkLineSource {
  return {
    lineCount: lines.length,
    lineAt: (index) => lines[index],
    sliceLines: (start, end) => lines.slice(start, end),
  };
}

let lastInput: string | null = null;
let lastResult: ParsedBlocks | null = null;

// ── helpers ──────────────────────────────────────────────

function isFenceOpener(line: string): { opened: boolean; lang: string } {
  const trimmed = line.trim();
  const m = /^\s{0,3}(`{3,}|~{3,})/.exec(trimmed);
  if (!m) return { opened: false, lang: "" };
  const info = trimmed.slice(m[0].length).trim();
  return { opened: true, lang: info.toLowerCase() };
}

function isFenceCloser(line: string, openerChar: string): boolean {
  const trimmed = line.trim();
  if (openerChar === "`") return /^\s{0,3}`{3,}\s*$/.test(trimmed);
  return /^\s{0,3}~{3,}\s*$/.test(trimmed);
}

function isMathDelimiter(line: string): boolean {
  const trimmed = line.trim();
  // 匹配数学公式块的开始和结束分隔符：
  // - 开头是 $$（开始分隔符）
  // - 结尾是 $$（结束分隔符）
  // - 或者整行就是 \[ 或 \]
  return (
    /^\$\$/.test(trimmed) ||
    /\$\$$/.test(trimmed) ||
    trimmed === "\\[" ||
    trimmed === "\\]"
  );
}

function isSetextUnderline(line: string): 1 | 2 | null {
  const trimmed = line.trim();
  if (/^=+\s*$/.test(trimmed)) return 1;
  if (/^-+\s*$/.test(trimmed)) return 2;
  return null;
}

function isThematicBreak(line: string): boolean {
  const trimmed = line.trim();
  return /^\s{0,3}(\*{3,}|-{3,}|_{3,})\s*$/.test(trimmed);
}

function isBlockquoteStart(line: string): boolean {
  return /^\s{0,3}>/.test(line);
}

function isListStart(line: string): boolean {
  const trimmed = line.trim();
  if (/^[-*+]\s/.test(trimmed)) return true;
  if (/^\d+[.)]\s/.test(trimmed)) return true;
  return false;
}

function isTableLine(line: string): boolean {
  const trimmed = line.trim();
  // BUG-030：不能凭"含 | 字符"判定表格——普通文本中的管道符（a | b、shell 管道）
  // 曾把段落误并入表格块导致 block 膨胀。要求以 | 开头/结尾，
  // 或去掉行内代码后仍至少有 2 个 |。
  if (/^\|/.test(trimmed) || /\|$/.test(trimmed)) return true;
  const pipeCount = (trimmed.match(/\|/g) || []).length;
  if (pipeCount >= 2) {
    const stripped = stripInlineCode(trimmed);
    return (stripped.match(/\|/g) || []).length >= 2;
  }
  return false;
}

function isHtmlBlockStart(line: string): {
  isStart: boolean;
  tagName: string | null;
} {
  const trimmed = line.trim();
  const match = /^<([a-z][a-z0-9-]*)\b/i.exec(trimmed);
  if (match) {
    return { isStart: true, tagName: match[1].toLowerCase() };
  }
  return { isStart: false, tagName: null };
}

function isHtmlBlockEnd(line: string, tagName: string): boolean {
  const trimmed = line.trim();
  const endTagRegex = new RegExp(`</${tagName}\\s*>`, "i");
  return endTagRegex.test(trimmed);
}

function stripInlineCode(line: string): string {
  return line.replace(/`[^`]*`/g, "");
}

function stripMarkdownLinks(text: string): string {
  // 移除 Markdown 链接格式，只保留链接文本
  // 匹配 [链接文本](链接地址) 格式
  let result = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  // 匹配 [链接文本][引用] 格式
  result = result.replace(/\[([^\]]+)\]\[[^\]]+\]/g, "$1");

  // 匹配 [链接文本] 隐式引用格式
  result = result.replace(/\[([^\]]+)\](?=\s|$)/g, "$1");

  return result;
}

function isReferenceDefinition(line: string): boolean {
  const trimmed = line.trim();
  return /^\[([^\]]+)\]:\s+(\S+|<[^>]+>)/.test(trimmed);
}

function isAbbreviationDefinition(line: string): boolean {
  const trimmed = line.trim();
  return /^\*\[([^\]]+)\]:\s+/.test(trimmed);
}

export function parseMarkdownBlocks(markdown: string): {
  blocks: MarkdownBlock[];
  tocItems: VirtualTocItem[];
  referenceDefinitions: string;
} {
  if (typeof markdown !== "string") markdown = "";
  if (markdown === lastInput && lastResult !== null) return lastResult;

  const lines = markdown.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  const tocItems: VirtualTocItem[] = [];
  const slugger = new GithubSlugger();
  const refDefLines: string[] = [];

  let i = 0;

  if (lines.length > 0 && lines[0].trim() === "---") {
    let closeIdx = -1;
    for (let fi = 1; fi < lines.length; fi++) {
      if (lines[fi].trim() === "---") {
        closeIdx = fi;
        break;
      }
    }
    if (closeIdx > 0) {
      const fmLines = lines.slice(0, closeIdx + 1);
      const fmBlock: MarkdownBlock = {
        id: `frontmatter-0`,
        type: "frontmatter",
        raw: fmLines.join("\n"),
        startLine: 0,
        endLine: closeIdx,
      };
      blocks.push(fmBlock);
      i = closeIdx + 1;
    }
  }

  while (i < lines.length) {
    const rawLine = lines[i];

    if (rawLine.trim() === "") {
      blocks.push({
        id: `blank-${i}`,
        type: "blank",
        raw: rawLine,
        startLine: i,
        endLine: i,
      });
      i += 1;
      continue;
    }

    if (isMathDelimiter(rawLine)) {
      const startLine = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i < lines.length) {
        contentLines.push(lines[i]);
        if (isMathDelimiter(lines[i])) break;
        i += 1;
      }

      blocks.push({
        id: `math-${startLine}`,
        type: "math",
        raw: contentLines.join("\n"),
        startLine,
        endLine: i,
      });

      i += 1;
      continue;
    }

    const fence = isFenceOpener(rawLine);
    if (fence.opened) {
      const openerChar = fence.lang
        ? (rawLine.trim().match(/^(`{3,}|~{3,})/)?.[1]?.[0] ?? "`")
        : "`";
      const lang = fence.lang;
      const startLine = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i < lines.length) {
        contentLines.push(lines[i]);
        if (isFenceCloser(lines[i], openerChar)) break;
        i += 1;
      }

      const raw = contentLines.join("\n");
      const isMermaid = lang === "mermaid" || lang === "mmd";
      const isPlantUML = lang === "plantuml" || lang === "puml";
      let blockType: MarkdownBlock["type"] = "code";
      if (isMermaid) blockType = "mermaid";
      else if (isPlantUML) blockType = "plantuml";

      blocks.push({
        id: `code-${startLine}`,
        type: blockType,
        raw,
        startLine,
        endLine: i,
      });

      i += 1;
      continue;
    }

    if (isThematicBreak(rawLine)) {
      blocks.push({
        id: `hr-${i}`,
        type: "thematicBreak",
        raw: rawLine,
        startLine: i,
        endLine: i,
      });
      i += 1;
      continue;
    }

    const stripped = stripInlineCode(rawLine);
    const atxMatch = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(stripped);
    if (atxMatch) {
      const level = atxMatch[1].length;
      const rawText = atxMatch[2].trim();
      const cleanText = stripMarkdownLinks(rawText);
      const id = slugger.slug(cleanText);
      const blockIndex = blocks.length;

      blocks.push({
        id: `heading-${i}`,
        type: "heading",
        raw: rawLine,
        startLine: i,
        endLine: i,
        headingLevel: level,
        headingText: cleanText,
        tocId: id,
      });

      if (level >= 1 && level <= 6) {
        tocItems.push({
          id,
          text: cleanText,
          level,
          blockIndex,
          startLine: i,
        });
      }

      i += 1;
      continue;
    }

    if (i + 1 < lines.length) {
      const nextLine = lines[i + 1];
      const setextLevel = isSetextUnderline(nextLine);

      if (setextLevel && rawLine.trim().length > 0) {
        const rawText = rawLine.trim();
        const cleanText = stripMarkdownLinks(rawText);
        const id = slugger.slug(cleanText);
        const blockIndex = blocks.length;

        blocks.push({
          id: `heading-${i}`,
          type: "heading",
          raw: rawLine + "\n" + nextLine,
          startLine: i,
          endLine: i + 1,
          headingLevel: setextLevel,
          headingText: cleanText,
          tocId: id,
        });

        if (setextLevel >= 1 && setextLevel <= 3) {
          tocItems.push({
            id,
            text: cleanText,
            level: setextLevel,
            blockIndex,
            startLine: i,
          });
        }

        i += 2;
        continue;
      }
    }

    if (isTableLine(rawLine)) {
      const startLine = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i < lines.length) {
        const next = lines[i];
        if (next.trim() === "" || !isTableLine(next)) break;
        contentLines.push(next);
        i += 1;
      }

      blocks.push({
        id: `table-${startLine}`,
        type: "table",
        raw: contentLines.join("\n"),
        startLine,
        endLine: i - 1,
      });
      continue;
    }

    if (isBlockquoteStart(rawLine)) {
      const startLine = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i < lines.length) {
        const next = lines[i];
        if (next.trim() === "") {
          if (i + 1 < lines.length && isBlockquoteStart(lines[i + 1])) {
            contentLines.push(next);
            i += 1;
            continue;
          }
          break;
        }
        if (!isBlockquoteStart(next) && !/^\s*$/.test(next)) break;
        contentLines.push(next);
        i += 1;
      }

      blocks.push({
        id: `blockquote-${startLine}`,
        type: "blockquote",
        raw: contentLines.join("\n"),
        startLine,
        endLine: i - 1,
      });
      continue;
    }

    if (isListStart(rawLine)) {
      const startLine = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i < lines.length) {
        const next = lines[i];
        if (next.trim() === "") {
          if (i + 1 < lines.length) {
            const after = lines[i + 1];
            if (/^\s{2,}/.test(after) || isListStart(after)) {
              contentLines.push(next);
              i += 1;
              continue;
            }
          }
          break;
        }
        if (/^\s{2,}/.test(next)) {
          contentLines.push(next);
          i += 1;
          continue;
        }
        if (isListStart(next)) {
          contentLines.push(next);
          i += 1;
          continue;
        }
        break;
      }

      blocks.push({
        id: `list-${startLine}`,
        type: "list",
        raw: contentLines.join("\n"),
        startLine,
        endLine: i - 1,
      });
      continue;
    }

    const htmlStart = isHtmlBlockStart(rawLine);
    if (htmlStart.isStart) {
      const startLine = i;
      const contentLines: string[] = [rawLine];
      const tagName = htmlStart.tagName;
      let foundEnd = false;

      const isSelfClosing =
        /\/>$/.test(rawLine.trim()) ||
        ["br", "hr", "img", "input", "meta", "link"].includes(tagName || "");

      i += 1;

      if (!isSelfClosing && tagName) {
        while (i < lines.length) {
          const next = lines[i];
          contentLines.push(next);

          if (isHtmlBlockEnd(next, tagName)) {
            foundEnd = true;
            i += 1;
            break;
          } else {
            i += 1;
          }
        }
      }

      if (!foundEnd && !isSelfClosing) {
        i = startLine + 1;
        contentLines.length = 1;

        while (i < lines.length) {
          const next = lines[i];
          if (next.trim() === "") break;
          contentLines.push(next);
          i += 1;
        }
      }

      blocks.push({
        id: `html-${startLine}`,
        type: "html",
        raw: contentLines.join("\n"),
        startLine,
        endLine: i - 1,
      });
      continue;
    }

    if (isReferenceDefinition(rawLine) || isAbbreviationDefinition(rawLine)) {
      refDefLines.push(rawLine);
      i += 1;
      while (
        i < lines.length &&
        (isReferenceDefinition(lines[i]) || isAbbreviationDefinition(lines[i]))
      ) {
        refDefLines.push(lines[i]);
        i += 1;
      }
      continue;
    }

    {
      const startLine = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i < lines.length) {
        const next = lines[i];
        if (next.trim() === "") break;
        if (
          isFenceOpener(next).opened ||
          isThematicBreak(next) ||
          /^\s{0,3}#{1,6}\s/.test(stripInlineCode(next))
        ) {
          break;
        }
        contentLines.push(next);
        i += 1;
      }

      blocks.push({
        id: `paragraph-${startLine}`,
        type: "paragraph",
        raw: contentLines.join("\n"),
        startLine,
        endLine: i - 1,
      });
    }
  }

  const result = {
    blocks,
    tocItems,
    referenceDefinitions: refDefLines.join("\n"),
  };
  lastInput = markdown;
  lastResult = result;
  return result;
}

const CHUNK_PARSE_CACHE = new Map<string, MarkdownBlock[]>();
const CHUNK_CACHE_MAX_SIZE = 50;

/**
 * chunk 缓存键：文档指纹 + 行范围 + 首末行长度。
 * 文档指纹（行数 + 总字符数）是必须的——缺少它时，不同文档在相同行范围
 * 且首末行长度相同会命中同一条目，返回对方的 blocks（跨文档碰撞）。
 */
function buildChunkCacheKey(
  source: ChunkLineSource,
  startLine: number,
  endLine: number,
  docFingerprint: string,
): string {
  const firstLine = source.lineAt(startLine) ?? "";
  const lastLine = source.lineAt(endLine) ?? "";
  return `${docFingerprint}:${startLine}-${endLine}:${firstLine.length}:${lastLine.length}`;
}

function parseChunk(
  source: ChunkLineSource,
  startLine: number,
  endLine: number,
  slugger: GithubSlugger,
  baseBlockIndex: number,
  docFingerprint: string,
): {
  blocks: MarkdownBlock[];
  tocItems: VirtualTocItem[];
  refDefLines: string[];
  nextLine: number;
} {
  const cacheKey = buildChunkCacheKey(source, startLine, endLine, docFingerprint);
  const cached = CHUNK_PARSE_CACHE.get(cacheKey);
  if (cached) {
    const tocItems: VirtualTocItem[] = [];
    const refDefLines: string[] = [];
    cached.forEach((block, idx) => {
      if (block.type === "heading" && block.tocId) {
        tocItems.push({
          id: block.tocId,
          text: block.headingText ?? "",
          level: block.headingLevel ?? 1,
          blockIndex: baseBlockIndex + idx,
          startLine: block.startLine,
        });
      }
    });
    return { blocks: cached, tocItems, refDefLines, nextLine: endLine + 1 };
  }

  const blocks: MarkdownBlock[] = [];
  const tocItems: VirtualTocItem[] = [];
  const refDefs: string[] = [];

  let i = startLine;

  if (
    startLine === 0 &&
    source.lineCount > 0 &&
    (source.lineAt(0) ?? "").trim() === "---"
  ) {
    let closeIdx = -1;
    for (let fi = 1; fi <= endLine && fi < source.lineCount; fi++) {
      if ((source.lineAt(fi) ?? "").trim() === "---") {
        closeIdx = fi;
        break;
      }
    }
    if (closeIdx > 0) {
      const fmLines = source.sliceLines(0, closeIdx + 1);
      const fmBlock: MarkdownBlock = {
        id: `frontmatter-0`,
        type: "frontmatter",
        raw: fmLines.join("\n"),
        startLine: 0,
        endLine: closeIdx,
      };
      blocks.push(fmBlock);
      i = closeIdx + 1;
    }
  }

  while (i <= endLine && i < source.lineCount) {
    const rawLine = source.lineAt(i) ?? "";

    if (rawLine.trim() === "") {
      blocks.push({
        id: `blank-${i}`,
        type: "blank",
        raw: rawLine,
        startLine: i,
        endLine: i,
      });
      i += 1;
      continue;
    }

    if (isMathDelimiter(rawLine)) {
      const start = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i <= endLine && i < source.lineCount) {
        const line = source.lineAt(i) ?? "";
        contentLines.push(line);
        if (isMathDelimiter(line)) break;
        i += 1;
      }

      blocks.push({
        id: `math-${start}`,
        type: "math",
        raw: contentLines.join("\n"),
        startLine: start,
        endLine: i,
      });

      i += 1;
      continue;
    }

    const fence = isFenceOpener(rawLine);
    if (fence.opened) {
      const openerChar = fence.lang
        ? (rawLine.trim().match(/^(`{3,}|~{3,})/)?.[1]?.[0] ?? "`")
        : "`";
      const lang = fence.lang;
      const start = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i <= endLine && i < source.lineCount) {
        const line = source.lineAt(i) ?? "";
        contentLines.push(line);
        if (isFenceCloser(line, openerChar)) break;
        i += 1;
      }

      const raw = contentLines.join("\n");
      const isMermaid = lang === "mermaid" || lang === "mmd";
      const isPlantUML = lang === "plantuml" || lang === "puml";
      let blockType: MarkdownBlock["type"] = "code";
      if (isMermaid) blockType = "mermaid";
      else if (isPlantUML) blockType = "plantuml";

      blocks.push({
        id: `code-${start}`,
        type: blockType,
        raw,
        startLine: start,
        endLine: i,
      });

      i += 1;
      continue;
    }

    if (isThematicBreak(rawLine)) {
      blocks.push({
        id: `hr-${i}`,
        type: "thematicBreak",
        raw: rawLine,
        startLine: i,
        endLine: i,
      });
      i += 1;
      continue;
    }

    const stripped = stripInlineCode(rawLine);
    const atxMatch = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(stripped);
    if (atxMatch) {
      const level = atxMatch[1].length;
      const rawText = atxMatch[2].trim();
      const cleanText = stripMarkdownLinks(rawText);
      const id = slugger.slug(cleanText);
      const blockIndex = baseBlockIndex + blocks.length;

      blocks.push({
        id: `heading-${i}`,
        type: "heading",
        raw: rawLine,
        startLine: i,
        endLine: i,
        headingLevel: level,
        headingText: cleanText,
        tocId: id,
      });

      if (level >= 1 && level <= 6) {
        tocItems.push({
          id,
          text: cleanText,
          level,
          blockIndex,
          startLine: i,
        });
      }

      i += 1;
      continue;
    }

    if (i + 1 < source.lineCount) {
      const nextLine = source.lineAt(i + 1) ?? "";
      const setextLevel = isSetextUnderline(nextLine);

      if (setextLevel && rawLine.trim().length > 0) {
        const rawText = rawLine.trim();
        const cleanText = stripMarkdownLinks(rawText);
        const id = slugger.slug(cleanText);
        const blockIndex = baseBlockIndex + blocks.length;

        blocks.push({
          id: `heading-${i}`,
          type: "heading",
          raw: rawLine + "\n" + nextLine,
          startLine: i,
          endLine: i + 1,
          headingLevel: setextLevel,
          headingText: cleanText,
          tocId: id,
        });

        if (setextLevel >= 1 && setextLevel <= 3) {
          tocItems.push({
            id,
            text: cleanText,
            level: setextLevel,
            blockIndex,
            startLine: i,
          });
        }

        i += 2;
        continue;
      }
    }

    if (isTableLine(rawLine)) {
      const start = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i <= endLine && i < source.lineCount) {
        const next = source.lineAt(i) ?? "";
        if (next.trim() === "" || !isTableLine(next)) break;
        contentLines.push(next);
        i += 1;
      }

      blocks.push({
        id: `table-${start}`,
        type: "table",
        raw: contentLines.join("\n"),
        startLine: start,
        endLine: i - 1,
      });
      continue;
    }

    if (isBlockquoteStart(rawLine)) {
      const start = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i <= endLine && i < source.lineCount) {
        const next = source.lineAt(i) ?? "";
        if (next.trim() === "") {
          if (
            i + 1 < source.lineCount &&
            isBlockquoteStart(source.lineAt(i + 1) ?? "")
          ) {
            contentLines.push(next);
            i += 1;
            continue;
          }
          break;
        }
        if (!isBlockquoteStart(next) && !/^\s*$/.test(next)) break;
        contentLines.push(next);
        i += 1;
      }

      blocks.push({
        id: `blockquote-${start}`,
        type: "blockquote",
        raw: contentLines.join("\n"),
        startLine: start,
        endLine: i - 1,
      });
      continue;
    }

    if (isListStart(rawLine)) {
      const start = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i <= endLine && i < source.lineCount) {
        const next = source.lineAt(i) ?? "";
        if (next.trim() === "") {
          if (i + 1 < source.lineCount) {
            const after = source.lineAt(i + 1) ?? "";
            if (/^\s{2,}/.test(after) || isListStart(after)) {
              contentLines.push(next);
              i += 1;
              continue;
            }
          }
          break;
        }
        if (/^\s{2,}/.test(next)) {
          contentLines.push(next);
          i += 1;
          continue;
        }
        if (isListStart(next)) {
          contentLines.push(next);
          i += 1;
          continue;
        }
        break;
      }

      blocks.push({
        id: `list-${start}`,
        type: "list",
        raw: contentLines.join("\n"),
        startLine: start,
        endLine: i - 1,
      });
      continue;
    }

    const htmlStart = isHtmlBlockStart(rawLine);
    if (htmlStart.isStart) {
      const start = i;
      const contentLines: string[] = [rawLine];
      const tagName = htmlStart.tagName;
      let foundEnd = false;

      const isSelfClosing =
        /\/>$/.test(rawLine.trim()) ||
        ["br", "hr", "img", "input", "meta", "link"].includes(tagName || "");

      i += 1;

      if (!isSelfClosing && tagName) {
        while (i <= endLine && i < source.lineCount) {
          const next = source.lineAt(i) ?? "";
          contentLines.push(next);

          if (isHtmlBlockEnd(next, tagName)) {
            foundEnd = true;
            i += 1;
            break;
          } else {
            i += 1;
          }
        }
      }

      if (!foundEnd && !isSelfClosing) {
        i = start + 1;
        contentLines.length = 1;

        while (i <= endLine && i < source.lineCount) {
          const next = source.lineAt(i) ?? "";
          if (next.trim() === "") break;
          contentLines.push(next);
          i += 1;
        }
      }

      blocks.push({
        id: `html-${start}`,
        type: "html",
        raw: contentLines.join("\n"),
        startLine: start,
        endLine: i - 1,
      });
      continue;
    }

    if (isReferenceDefinition(rawLine) || isAbbreviationDefinition(rawLine)) {
      refDefs.push(rawLine);
      i += 1;
      while (
        i <= endLine &&
        i < source.lineCount &&
        (isReferenceDefinition(source.lineAt(i) ?? "") ||
          isAbbreviationDefinition(source.lineAt(i) ?? ""))
      ) {
        refDefs.push(source.lineAt(i) ?? "");
        i += 1;
      }
      continue;
    }

    {
      const start = i;
      const contentLines: string[] = [rawLine];

      i += 1;
      while (i <= endLine && i < source.lineCount) {
        const next = source.lineAt(i) ?? "";
        if (next.trim() === "") break;
        if (
          isFenceOpener(next).opened ||
          isThematicBreak(next) ||
          /^\s{0,3}#{1,6}\s/.test(stripInlineCode(next))
        ) {
          break;
        }
        contentLines.push(next);
        i += 1;
      }

      blocks.push({
        id: `paragraph-${start}`,
        type: "paragraph",
        raw: contentLines.join("\n"),
        startLine: start,
        endLine: i - 1,
      });
    }
  }

  CHUNK_PARSE_CACHE.set(cacheKey, blocks);
  // FIFO 淘汰：Map 保持插入顺序，超容量时删最旧条目，防止无上限增长
  if (CHUNK_PARSE_CACHE.size > CHUNK_CACHE_MAX_SIZE) {
    const oldestKey = CHUNK_PARSE_CACHE.keys().next().value;
    if (oldestKey !== undefined) CHUNK_PARSE_CACHE.delete(oldestKey);
  }

  return { blocks, tocItems, refDefLines: refDefs, nextLine: i };
}

export function parseMarkdownBlocksChunked(
  markdown: string,
  options?: {
    initialLines?: number;
    chunkSize?: number;
    performanceConfig?: ReaderPerformanceConfig;
  },
): {
  lines: string[];
  initialBlocks: MarkdownBlock[];
  initialTocItems: VirtualTocItem[];
  referenceDefinitions: string;
  parseNextChunk: (currentBlockCount: number) => {
    blocks: MarkdownBlock[];
    tocItems: VirtualTocItem[];
    refDefLines: string[];
    done: boolean;
  };
  totalLines: number;
} {
  if (typeof markdown !== "string") markdown = "";
  const lines = markdown.split(/\r?\n/);
  const totalLines = lines.length;
  // 文档指纹：行数 + 总字符数（+1 补每行换行）。仅用于隔离 chunk 缓存，不做内容寻址
  const docFingerprint = `${lines.length}:${lines.reduce((sum, l) => sum + l.length + 1, 0)}`;
  const config = options?.performanceConfig ?? DefaultReaderConfig.performance;
  const initialLinesCount = options?.initialLines ?? config.initialParseLines;
  const chunkSize = options?.chunkSize ?? config.chunkSize;

  const slugger = new GithubSlugger();

  const source = arrayLineSource(lines);
  const initialEndLine = Math.min(initialLinesCount, totalLines) - 1;
  const {
    blocks: initialBlocks,
    tocItems: initialTocItems,
    refDefLines,
  } = parseChunk(source, 0, initialEndLine, slugger, 0, docFingerprint);

  let currentParseLine = initialEndLine + 1;
  const accumulatedSlugger = slugger;

  const parseNextChunk = (currentBlockCount: number) => {
    if (currentParseLine >= totalLines) {
      return {
        blocks: [],
        tocItems: [],
        refDefLines: [],
        done: true,
      };
    }

    const endLine = Math.min(currentParseLine + chunkSize - 1, totalLines - 1);

    const {
      blocks,
      tocItems,
      refDefLines: chunkRefDefs,
      nextLine,
    } = parseChunk(
      source,
      currentParseLine,
      endLine,
      accumulatedSlugger,
      currentBlockCount,
      docFingerprint,
    );

    currentParseLine = nextLine;

    return {
      blocks,
      tocItems,
      refDefLines: chunkRefDefs,
      done: currentParseLine >= totalLines,
    };
  };

  return {
    lines,
    initialBlocks: initialBlocks,
    initialTocItems: initialTocItems,
    referenceDefinitions: refDefLines.join("\n"),
    parseNextChunk,
    totalLines,
  };
}

export interface PagedChunkedParser {
  initialBlocks: MarkdownBlock[];
  initialTocItems: VirtualTocItem[];
  referenceDefinitions: string;
  totalLines: number;
  parseNextChunk: (currentBlockCount: number) => Promise<{
    blocks: MarkdownBlock[];
    tocItems: VirtualTocItem[];
    refDefLines: string[];
    done: boolean;
  }>;
}

/**
 * 分页版分块解析器：按需从 Rust 文档会话拉取行窗口，语义复用同一个 parseChunk，
 * 避免前端持有整篇字符串与行数组。
 */
export async function createPagedChunkedParser(params: {
  totalLines: number;
  docFingerprint: string;
  performanceConfig?: ReaderPerformanceConfig;
  initialLines?: number;
  chunkSize?: number;
  fetchLines: (startLine: number, count: number) => Promise<string[]>;
}): Promise<PagedChunkedParser> {
  const totalLines = Math.max(0, params.totalLines);
  const config = params.performanceConfig ?? DefaultReaderConfig.performance;
  const initialLinesCount = params.initialLines ?? config.initialParseLines;
  const chunkSize = params.chunkSize ?? config.chunkSize;
  const slugger = new GithubSlugger();

  const makeSource = (
    windowStart: number,
    windowLines: string[],
  ): ChunkLineSource => ({
    lineCount: totalLines,
    lineAt: (index) => {
      const offset = index - windowStart;
      return offset >= 0 && offset < windowLines.length
        ? windowLines[offset]
        : undefined;
    },
    sliceLines: (start, endExclusive) => {
      const out: string[] = [];
      for (let i = start; i < endExclusive && i < totalLines; i++) {
        out.push(windowLines[i - windowStart] ?? "");
      }
      return out;
    },
  });

  const loadWindow = async (startLine: number, endLineInclusive: number) => {
    const count = endLineInclusive - startLine + 1;
    if (count <= 0) return [];
    return params.fetchLines(startLine, count);
  };

  const initialEndLine = Math.min(initialLinesCount, totalLines) - 1;
  let initialBlocks: MarkdownBlock[] = [];
  let initialTocItems: VirtualTocItem[] = [];
  let initialRefDefs: string[] = [];
  if (initialEndLine >= 0) {
    const lookaheadEnd = Math.min(initialEndLine + 1, totalLines - 1);
    const windowLines = await loadWindow(0, lookaheadEnd);
    const source = makeSource(0, windowLines);
    const result = parseChunk(
      source,
      0,
      initialEndLine,
      slugger,
      0,
      params.docFingerprint,
    );
    initialBlocks = result.blocks;
    initialTocItems = result.tocItems;
    initialRefDefs = result.refDefLines;
  }

  let currentParseLine = initialEndLine + 1;
  let queue: Promise<unknown> = Promise.resolve();

  const doParseNext = async (currentBlockCount: number) => {
    if (currentParseLine >= totalLines) {
      return {
        blocks: [] as MarkdownBlock[],
        tocItems: [] as VirtualTocItem[],
        refDefLines: [] as string[],
        done: true,
      };
    }
    const endLine = Math.min(currentParseLine + chunkSize - 1, totalLines - 1);
    const lookaheadEnd = Math.min(endLine + 1, totalLines - 1);
    const windowLines = await loadWindow(currentParseLine, lookaheadEnd);
    const source = makeSource(currentParseLine, windowLines);
    const result = parseChunk(
      source,
      currentParseLine,
      endLine,
      slugger,
      currentBlockCount,
      params.docFingerprint,
    );
    currentParseLine = result.nextLine;
    return {
      blocks: result.blocks,
      tocItems: result.tocItems,
      refDefLines: result.refDefLines,
      done: currentParseLine >= totalLines,
    };
  };

  const parseNextChunk = (currentBlockCount: number) => {
    const run = queue.then(() => doParseNext(currentBlockCount));
    queue = run.catch(() => {});
    return run;
  };

  return {
    initialBlocks,
    initialTocItems,
    referenceDefinitions: initialRefDefs.join("\n"),
    totalLines,
    parseNextChunk,
  };
}
