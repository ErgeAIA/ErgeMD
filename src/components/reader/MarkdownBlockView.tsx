import { useQuickEdit } from "@/hooks/useQuickEdit";
import { useSettingsStore } from "@/stores/settingsStore";
import type { MarkdownBlock } from "@/types/markdownBlock";
import React, {
  Suspense,
  lazy,
  memo,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema, type Options } from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import remarkEmoji from "remark-emoji";
import remarkGfm from "remark-gfm";
import {
  getLoadedKatexRuntime,
  hasMathSyntax,
  loadKatexRuntime,
  markKatexNeeded,
} from "@/utils/katexLoader";
import CodeBlock from "./CodeBlock";
import ContextMenuImage from "./ContextMenuImage";
import ContextMenuLink from "./ContextMenuLink";
// 图表组件及其渲染器整体按需拆分：无 mermaid/plantuml 块的文档不加载这些分块
const LazyMermaidBlock = lazy(() => import("./LazyMermaidBlock"));
const LazyPlantUMLBlock = lazy(() => import("./LazyPlantUMLBlock"));
import {
  useObsidianModule,
  preprocessObsidianSyntax,
  ObsidianFrontmatter,
} from "@/components/obsidian";

import remarkAbbr from "@syenchuk/remark-abbr";
import remarkSupersub from "remark-supersub";
import { encodeBlockDataRaw } from "@/utils/quickEditLines";

// ── 共享的 remarkPlugins / rehypePlugins ──────────────

type RemarkPlugins = Parameters<
  typeof import("react-markdown").default
>[0]["remarkPlugins"];
type RehypePlugins = Parameters<
  typeof import("react-markdown").default
>[0]["rehypePlugins"];
type KatexRuntime = NonNullable<ReturnType<typeof getLoadedKatexRuntime>>;

// remark-math 位置保持原顺序（Gfm 之后、emoji/abbr 之前）；未加载 KaTeX 时
// 使用不含数学插件的基线插件表，普通无公式文档不触发 KaTeX 分块下载。
const REMARK_PLUGINS_BEFORE_MATH = [
  remarkSupersub,
  [remarkGfm, { singleTilde: false }],
] as unknown as RemarkPlugins;
const REMARK_PLUGINS_AFTER_MATH = [
  remarkEmoji,
  remarkAbbr,
] as unknown as RemarkPlugins;
const BASE_REMARK_PLUGINS = [
  ...(REMARK_PLUGINS_BEFORE_MATH ?? []),
  ...(REMARK_PLUGINS_AFTER_MATH ?? []),
] as unknown as RemarkPlugins;
// 消毒原始 HTML：拦截 script/事件属性/javascript: 协议；
// 放行 className/id/style/data-*（obsidian 预处理的 wikilink/embed/block-id
// span 与 baseComponents 的 style 透传依赖这些属性）；
// img src 放行 data: 以支持内嵌 base64 图片。
// 默认白名单不含 mark/abbr/u（obsidian 高亮、remark-abbr 依赖），在此补上。
// rehype-slug 排在其后执行，生成的标题 id 不会被 clobber。
const SANITIZE_SCHEMA: Options = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "mark", "abbr", "u"],
  attributes: {
    ...defaultSchema.attributes,
    "*": [
      ...(defaultSchema.attributes?.["*"] ?? []),
      "className",
      "id",
      "name",
      "style",
      "data-*",
    ],
  },
  protocols: {
    ...defaultSchema.protocols,
    src: [...(defaultSchema.protocols?.src ?? []), "data"],
  },
};

const BASE_REHYPE_PLUGINS = [
  rehypeRaw,
  [rehypeSanitize, SANITIZE_SCHEMA],
  rehypeSlug,
] as unknown as RehypePlugins;

function buildRemarkPlugins(katex: KatexRuntime | null): RemarkPlugins {
  if (!katex) return BASE_REMARK_PLUGINS;
  return [
    ...(REMARK_PLUGINS_BEFORE_MATH ?? []),
    katex.remarkMath,
    ...(REMARK_PLUGINS_AFTER_MATH ?? []),
  ] as unknown as RemarkPlugins;
}

function buildRehypePlugins(katex: KatexRuntime | null): RehypePlugins {
  if (!katex) return BASE_REHYPE_PLUGINS;
  return [
    ...(BASE_REHYPE_PLUGINS ?? []),
    katex.rehypeKatex,
  ] as unknown as RehypePlugins;
}

function useKatexRuntime(enabled: boolean): KatexRuntime | null {
  if (enabled) markKatexNeeded();
  const [runtime, setRuntime] = useState<KatexRuntime | null>(() =>
    getLoadedKatexRuntime(),
  );

  useEffect(() => {
    if (!enabled || runtime) return;
    let cancelled = false;
    loadKatexRuntime()
      .then((loaded) => {
        if (!cancelled) setRuntime(loaded);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("Failed to load KaTeX runtime:", err);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, runtime]);

  return runtime;
}

// react-markdown 自带的 defaultUrlTransform 不放行 data:，会把内嵌 base64 图片的
// src 剥成空串（此转换发生在 rehype 插件之后、渲染之前）。放行 data:image/*，
// 其余沿用默认白名单（http/https/mailto 等，javascript: 仍被拦截）
function urlTransformAllowDataImages(url: string): string {
  if (url.startsWith("data:image/")) {
    return url;
  }
  return defaultUrlTransform(url);
}

// ── 组件 ──────────────────────────────────────────────

interface MarkdownBlockViewProps {
  block: MarkdownBlock;
  referenceDefinitions?: string;
  /** 导出全量渲染时跳过 data-raw 编码副本，降低大文档导出 DOM 峰值内存 */
  hideDataRaw?: boolean;
}

const MarkdownBlockView: React.FC<MarkdownBlockViewProps> = memo(
  ({ block, referenceDefinitions, hideDataRaw = false }) => {
    // 每个块一个唯一渐变 id：同一文档多个分隔线时不再重复 DOM id
    const hrGradientId = useId();
    const { startEdit } = useQuickEdit();
    const paragraphSpacing = useSettingsStore(
      (s) => s.readingSettings.paragraphSpacing,
    );
    const katexEligible =
      block.type !== "code" &&
      block.type !== "mermaid" &&
      block.type !== "plantuml";
    const needsKatex =
      block.type === "math" || (katexEligible && hasMathSyntax(block.raw));
    const katexRuntime = useKatexRuntime(needsKatex);
    const remarkPlugins = useMemo(
      () => buildRemarkPlugins(katexRuntime),
      [katexRuntime],
    );
    const rehypePlugins = useMemo(
      () => buildRehypePlugins(katexRuntime),
      [katexRuntime],
    );
    // 导出模式跳过普通块的 data-raw，避免整篇源码经 URI 编码后常驻 DOM；
    // mermaid 保留 data-raw 作为导出兜底取回图表的最后来源。
    const rawDataAttr = (
      raw: string,
      startLine?: number,
      endLine?: number,
    ): string | undefined => {
      if (hideDataRaw && block.type !== "mermaid") return undefined;
      if (startLine !== undefined && endLine !== undefined) {
        return encodeBlockDataRaw(raw, startLine, endLine);
      }
      return encodeURIComponent(raw);
    };

    // ── Heading block：使用 ReactMarkdown 渲染，支持链接等内联元素 ──
    if (block.type === "heading") {
      const level = block.headingLevel ?? 1;

      // 从 raw 中提取标题内容（去掉 # 号）
      const headingContent = block.raw
        .replace(/^\s{0,3}#{1,6}\s*/, "")
        .replace(/\s*#+\s*$/, "")
        .trim();

      return (
        <div
          data-block-type="heading"
          data-toc-id={block.tocId}
          data-raw={rawDataAttr(block.raw)}
          className="markdown-body"
        >
          <ReactMarkdown
            remarkPlugins={remarkPlugins}
            rehypePlugins={rehypePlugins}
            urlTransform={urlTransformAllowDataImages}
          >
            {`${"#".repeat(level)} ${headingContent}`}
          </ReactMarkdown>
        </div>
      );
    }

    // ── Mermaid block：使用 LazyMermaidBlock 懒渲染 ─
    if (block.type === "mermaid") {
      const codeLines = block.raw.split("\n");
      const code = codeLines.slice(1, -1).join("\n").trim();

      return (
        <div
          data-block-type="mermaid"
          data-raw={rawDataAttr(block.raw, block.startLine, block.endLine)}
        >
          <Suspense
            fallback={<div data-block-type="mermaid" className="my-4" />}
          >
            <LazyMermaidBlock
              code={code}
              raw={block.raw}
              startLine={block.startLine}
              endLine={block.endLine}
            />
          </Suspense>
        </div>
      );
    }

    // ── PlantUML block：使用 LazyPlantUMLBlock 懒渲染 ─
    if (block.type === "plantuml") {
      const codeLines = block.raw.split("\n");
      const code = codeLines.slice(1, -1).join("\n").trim();

      return (
        <div
          data-block-type="plantuml"
          data-raw={rawDataAttr(block.raw, block.startLine, block.endLine)}
        >
          <Suspense
            fallback={<div data-block-type="plantuml" className="my-4" />}
          >
            <LazyPlantUMLBlock
              code={code}
              raw={block.raw}
              startLine={block.startLine}
              endLine={block.endLine}
            />
          </Suspense>
        </div>
      );
    }

    // ── Math block：数学公式 ──
    if (block.type === "math") {
      return (
        <div
          data-block-type="math"
          data-raw={rawDataAttr(block.raw)}
          className="my-4"
        >
          <ReactMarkdown
            remarkPlugins={remarkPlugins}
            rehypePlugins={rehypePlugins}
            urlTransform={urlTransformAllowDataImages}
          >
            {block.raw}
          </ReactMarkdown>
        </div>
      );
    }

    // ── Blank block ──
    if (block.type === "blank") {
      return <div data-block-type="blank" style={{ height: "0.5em" }} />;
    }

    // ── Frontmatter block ──
    if (block.type === "frontmatter") {
      return (
        <div
          data-block-type="frontmatter"
          data-raw={rawDataAttr(block.raw, block.startLine, block.endLine)}
          onDoubleClick={(e) => {
            const target = e.target as HTMLElement;
            if (target.closest("a, button, input, select, textarea")) return;
            startEdit(target);
          }}
        >
          <ObsidianFrontmatter raw={block.raw} />
        </div>
      );
    }

    // ── Thematic break ──
    if (block.type === "thematicBreak") {
      return (
        <div
          style={{ margin: "2em 0" }}
          data-raw={rawDataAttr(block.raw, block.startLine, block.endLine)}
        >
          <svg
            width="100%"
            height="2"
            viewBox="0 0 100 2"
            preserveAspectRatio="none"
            style={{ display: "block" }}
          >
            <defs>
              <linearGradient id={hrGradientId}>
                <stop offset="0%" stopColor="var(--accent-cyan, #00FFFF)" />
                <stop offset="100%" stopColor="var(--accent-purple, #BF00FF)" />
              </linearGradient>
            </defs>
            <path d="M0,1 Q50,0 100,1 Q50,2 0,1 Z" fill={`url(#${hrGradientId})`} />
          </svg>
        </div>
      );
    }

    // ── 其他 block：使用 ReactMarkdown 渲染 ──
    const obsidianComponents = useObsidianModule(
      block.raw,
      block.raw,
      block.startLine,
      block.endLine,
    );
    const processedRaw = useMemo(
      () => preprocessObsidianSyntax(block.raw),
      [block.raw],
    );

    const baseComponents = useMemo(
      () => ({
        h1(props: React.HTMLAttributes<HTMLHeadingElement>) {
          const { children, ...rest } = props;
          return <h1 {...rest}>{children}</h1>;
        },
        h2(props: React.HTMLAttributes<HTMLHeadingElement>) {
          const { children, ...rest } = props;
          return <h2 {...rest}>{children}</h2>;
        },
        h3(props: React.HTMLAttributes<HTMLHeadingElement>) {
          const { children, ...rest } = props;
          return <h3 {...rest}>{children}</h3>;
        },
        h4(props: React.HTMLAttributes<HTMLHeadingElement>) {
          const { children, ...rest } = props;
          return <h4 {...rest}>{children}</h4>;
        },
        p(props: React.HTMLAttributes<HTMLParagraphElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <p
              {...rest}
              style={{
                color: "var(--text-primary)",
                margin: `0 0 ${paragraphSpacing}px 0`,
                lineHeight: "inherit",
                ...incomingStyle,
              }}
            >
              {children}
            </p>
          );
        },
        ul(props: React.HTMLAttributes<HTMLUListElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <ul
              {...rest}
              style={{
                color: "var(--text-primary)",
                paddingLeft: "1.5em",
                marginBottom: "1em",
                listStyleType: "disc",
                listStylePosition: "outside",
                ...incomingStyle,
              }}
            >
              {children}
            </ul>
          );
        },
        ol(props: React.HTMLAttributes<HTMLOListElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <ol
              {...rest}
              style={{
                color: "var(--text-primary)",
                paddingLeft: "1.5em",
                marginBottom: "1em",
                listStyleType: "decimal",
                listStylePosition: "outside",
                ...incomingStyle,
              }}
            >
              {children}
            </ol>
          );
        },
        li(props: React.HTMLAttributes<HTMLLIElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <li
              {...rest}
              style={{
                marginBottom: "0.3em",
                lineHeight: "inherit",
                ...incomingStyle,
              }}
            >
              {children}
            </li>
          );
        },
        a(props: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
          return <ContextMenuLink {...props} />;
        },
        blockquote(
          props: React.HTMLAttributes<HTMLQuoteElement> & {
            children?: React.ReactNode;
          },
        ) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <blockquote
              {...rest}
              style={{
                borderLeft: "3px solid var(--accent-purple)",
                paddingLeft: "1em",
                marginLeft: 0,
                marginRight: 0,
                marginBottom: "1em",
                color: "var(--blockquote-text)",
                ...incomingStyle,
              }}
            >
              {children}
            </blockquote>
          );
        },
        table(props: React.HTMLAttributes<HTMLTableElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <div className="overflow-x-auto" style={{ marginBottom: "1em" }}>
              <table
                {...rest}
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  color: "var(--text-primary)",
                  fontSize: "0.9em",
                  ...incomingStyle,
                }}
              >
                {children}
              </table>
            </div>
          );
        },
        thead(props: React.HTMLAttributes<HTMLTableSectionElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <thead
              {...rest}
              style={{
                borderBottom: "1px solid var(--divider)",
                ...incomingStyle,
              }}
            >
              {children}
            </thead>
          );
        },
        th(
          props: React.HTMLAttributes<HTMLTableCellElement> & {
            align?: string;
            node?: { properties?: { align?: string } };
          },
        ) {
          const { children, style, align, node, ...restProps } = props;
          const resolvedAlign = align || node?.properties?.align;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <th
              {...restProps}
              style={{
                padding: "0.6em 1em",
                fontWeight: 600,
                color: "var(--text-heading)",
                ...incomingStyle,
                textAlign: (incomingStyle?.textAlign ||
                  resolvedAlign) as React.CSSProperties["textAlign"],
              }}
            >
              {children}
            </th>
          );
        },
        td(
          props: React.HTMLAttributes<HTMLTableCellElement> & {
            align?: string;
            node?: { properties?: { align?: string } };
          },
        ) {
          const { children, style, align, node, ...restProps } = props;
          const resolvedAlign = align || node?.properties?.align;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <td
              {...restProps}
              style={{
                padding: "0.5em 1em",
                borderBottom: "1px solid var(--divider)",
                ...incomingStyle,
                ...(resolvedAlign
                  ? {
                      textAlign:
                        resolvedAlign as React.CSSProperties["textAlign"],
                    }
                  : {}),
              }}
            >
              {children}
            </td>
          );
        },
        img(props: React.ImgHTMLAttributes<HTMLImageElement>) {
          return <ContextMenuImage {...props} />;
        },
        code(
          props: React.HTMLAttributes<HTMLElement> & {
            inline?: boolean;
            node?: unknown;
            className?: string;
            children?: React.ReactNode;
          },
        ) {
          const { className, children, style, ...rest } = props;
          const match = /language-(\w+)/.exec(className || "");
          const isInline = !match;
          const incomingStyle = style as React.CSSProperties | undefined;

          if (isInline) {
            return (
              <code
                style={{
                  background: "var(--inline-code-bg)",
                  color: "var(--inline-code-text)",
                  border: "1px solid rgba(var(--accent-pink-rgb), 0.16)",
                  padding: "0.12em 0.32em",
                  borderRadius: "0.25em",
                  fontSize: "0.9em",
                  fontFamily: "var(--font-mono)",
                  ...incomingStyle,
                }}
                {...rest}
              >
                {children}
              </code>
            );
          }

          const language = match[1];
          const codeString = String(children).replace(/\n$/, "");
          return <CodeBlock language={language} code={codeString} />;
        },
        pre(
          props: React.HTMLAttributes<HTMLPreElement> & {
            node?: unknown;
            children?: React.ReactNode;
          },
        ) {
          const { children, ...rest } = props;
          const child = React.Children.toArray(children)[0] as
            | React.ReactElement
            | undefined;
          if (
            child &&
            child.props &&
            typeof (child.props as { className?: string }).className ===
              "string" &&
            (child.props as { className?: string }).className?.includes(
              "language-mermaid",
            )
          ) {
            const codeString = String(
              (child.props as { children?: React.ReactNode }).children,
            ).replace(/\n$/, "");
            return (
              <Suspense fallback={<div data-block-type="mermaid" />}>
                <LazyMermaidBlock code={codeString} />
              </Suspense>
            );
          }
          return <pre {...rest}>{children}</pre>;
        },
        hr() {
          return (
            <div style={{ margin: "2em 0" }}>
              <svg
                width="100%"
                height="2"
                viewBox="0 0 100 2"
                preserveAspectRatio="none"
                style={{ display: "block" }}
              >
                <defs>
                  <linearGradient id={hrGradientId}>
                    <stop offset="0%" stopColor="var(--accent-cyan, #00FFFF)" />
                    <stop
                      offset="100%"
                      stopColor="var(--accent-purple, #BF00FF)"
                    />
                  </linearGradient>
                </defs>
                <path
                  d="M0,1 Q50,0 100,1 Q50,2 0,1 Z"
                  fill={`url(#${hrGradientId})`}
                />
              </svg>
            </div>
          );
        },
        strong(
          props: React.HTMLAttributes<HTMLElement> & {
            node?: unknown;
          },
        ) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <strong
              {...rest}
              style={{
                color: "inherit",
                fontWeight: 700,
                ...incomingStyle,
              }}
            >
              {children}
            </strong>
          );
        },
        em(
          props: React.HTMLAttributes<HTMLElement> & {
            node?: unknown;
          },
        ) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <em
              {...rest}
              style={{
                color: "var(--text-primary)",
                fontStyle: "italic",
                ...incomingStyle,
              }}
            >
              {children}
            </em>
          );
        },
        del(props: React.HTMLAttributes<HTMLElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <del
              {...rest}
              style={{
                color: "var(--text-secondary)",
                textDecoration: "line-through",
                ...incomingStyle,
              }}
            >
              {children}
            </del>
          );
        },
        kbd(props: React.HTMLAttributes<HTMLElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <kbd
              {...rest}
              style={{
                display: "inline-block",
                padding: "2px 6px",
                fontSize: "0.85em",
                fontFamily: "var(--font-mono)",
                color: "var(--text-primary)",
                backgroundColor: "var(--bg-code)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "0.25em",
                boxShadow: "inset 0 -1px 0 var(--border-subtle)",
                ...incomingStyle,
              }}
            >
              {children}
            </kbd>
          );
        },
        mark(props: React.HTMLAttributes<HTMLElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <mark
              {...rest}
              style={{
                backgroundColor: "var(--search-highlight)",
                color: "var(--text-primary)",
                padding: "0.05em 0.2em",
                borderRadius: "0.2em",
                ...incomingStyle,
              }}
            >
              {children}
            </mark>
          );
        },

        abbr(props: React.HTMLAttributes<HTMLElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <abbr
              {...rest}
              style={{
                textDecoration: "underline dotted var(--text-muted)",
                cursor: "help",
                ...incomingStyle,
              }}
            >
              {children}
            </abbr>
          );
        },

        // <details> 折叠块 - 保留原生行为
        details(props: React.DetailsHTMLAttributes<HTMLDetailsElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <details
              {...rest}
              style={{
                margin: "1em 0",
                padding: "0.5em 1em",
                border: "1px solid var(--divider)",
                borderRadius: "6px",
                backgroundColor: "var(--hover-bg-subtle)",
                ...incomingStyle,
              }}
            >
              {children}
            </details>
          );
        },

        // <summary> 折叠标题 - 保留原生行为
        summary(props: React.HTMLAttributes<HTMLElement>) {
          const { children, style, ...rest } = props;
          const incomingStyle = style as React.CSSProperties | undefined;
          return (
            <summary
              {...rest}
              style={{
                cursor: "pointer",
                fontWeight: 600,
                color: "var(--accent-cyan)",
                padding: "0.3em 0",
                userSelect: "none",
                ...incomingStyle,
              }}
            >
              {children}
            </summary>
          );
        },
      }),
      [paragraphSpacing, block.raw],
    );

    const components = useMemo(
      () => ({
        ...baseComponents,
        ...obsidianComponents,
      }),
      [baseComponents, obsidianComponents],
    );

    return (
      <div
        className="markdown-body"
        data-block-type={block.type}
        data-raw={rawDataAttr(block.raw, block.startLine, block.endLine)}
        onDoubleClick={(e) => {
          const target = e.target as HTMLElement;
          if (
            target.closest(
              "a, code, pre, button, .mermaid, img, input, select, textarea",
            )
          )
            return;
          startEdit(target);
        }}

        style={
          {
            color: "var(--text-primary)",
            wordBreak: "break-word",
            overflowWrap: "break-word",
            "--katex-font-size": "1.15em",
          } as React.CSSProperties
        }
      >
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
          urlTransform={urlTransformAllowDataImages}
          components={components}
        >
          {referenceDefinitions
            ? `${processedRaw}\n\n${referenceDefinitions}`
            : processedRaw}
        </ReactMarkdown>
      </div>
    );
  },
);

MarkdownBlockView.displayName = "MarkdownBlockView";

export default MarkdownBlockView;
