import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { existsSync, readFileSync } from "node:fs";
import path from "path";
import { defineConfig, type Plugin } from "vite";
import { ViteImageOptimizer } from "vite-plugin-image-optimizer";

const host = process.env.TAURI_DEV_HOST;

interface LazyGroup {
  label: string;
  modulePattern: RegExp;
}

/**
 * 构建期断言：指定运行时必须保持懒加载（不得被入口静态 import 或 index.html 预加载）。
 *
 * mermaid：曾合并进单个 ~9MB 分块并被入口静态拉入，欢迎页即解析执行。
 * katex / highlight.js：只能经动态 import 按需加载，避免首屏下载和解析。
 */
function assertModulesStayLazy(
  ruleName: string,
  groups: LazyGroup[],
): Plugin {
  return {
    name: `ergemd:${ruleName}`,
    apply: "build",
    writeBundle(options, bundle) {
      const chunks = Object.values(bundle).filter(
        (item) => item.type === "chunk",
      );
      const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));

      // 从入口沿静态 import 走一遍：能走到的分块都会随启动一起加载执行
      const staticReachable = new Set<string>();
      const queue = chunks
        .filter((chunk) => chunk.isEntry)
        .map((chunk) => chunk.fileName);
      while (queue.length > 0) {
        const file = queue.pop()!;
        if (staticReachable.has(file)) continue;
        staticReachable.add(file);
        for (const dep of byFile.get(file)?.imports ?? []) {
          queue.push(dep);
        }
      }

      // index.html 的 preload / script 引用同样会在启动时请求对应分块
      const htmlFile = path.resolve(options.dir ?? "dist", "index.html");
      const html = bundle["index.html"];
      const htmlSource =
        html && html.type === "asset"
          ? String(html.source)
          : existsSync(htmlFile)
            ? readFileSync(htmlFile, "utf8")
            : "";
      const refs: string[] = [];
      const refPattern = /\b(?:href|src)="([^"]+)"/g;
      let refMatch: RegExpExecArray | null;
      while ((refMatch = refPattern.exec(htmlSource)) !== null) {
        refs.push(
          refMatch[1].replace(/^\.?\//, "").replace(/^assets\//, ""),
        );
      }

      const errors: string[] = [];
      for (const group of groups) {
        const files = new Set(
          chunks
            .filter((chunk) =>
              chunk.moduleIds.some((id) => group.modulePattern.test(id)),
            )
            .map((chunk) => chunk.fileName),
        );
        if (files.size === 0) {
          errors.push(`未在构建产物中找到 ${group.label} 运行时，断言规则可能已失效`);
        }
        files.forEach((file) => {
          if (staticReachable.has(file)) {
            errors.push(
              `入口静态可达 ${group.label} 分块 ${file}，会随启动一起加载执行`,
            );
          }
          const importedCss = (
            byFile.get(file) as
              | { viteMetadata?: { importedCss?: Set<string> } }
              | undefined
          )?.viteMetadata?.importedCss;
          const assetNames = new Set<string>([file.replace(/^assets\//, "")]);
          importedCss?.forEach((css) =>
            assetNames.add(css.replace(/^assets\//, "")),
          );
          assetNames.forEach((name) => {
            if (refs.some((ref) => ref === name)) {
              errors.push(
                `index.html 预加载/引用了 ${group.label} 资源 ${file}`,
              );
            }
          });
        });
      }

      if (errors.length > 0) {
        throw new Error(
          `[ergemd:${ruleName}] ${groups.map((g) => g.label).join("/")} 必须保持懒加载：\n- ${errors.join("\n- ")}`,
        );
      }
    },
  };
}

function assertMermaidStaysLazy(): Plugin {
  const mermaidModule =
    /(?:node_modules[\\/](?:mermaid|@mermaid-js|cytoscape|dagre-d3-es|d3(?:-[a-z0-9-]+)?)[\\/]|components[\\/]reader[\\/](?:Lazy)?Mermaid(?:Diagram|Block)\.tsx)/i;
  const plantumlModule =
    /(?:node_modules[\\/]@plantuml[\\/]|components[\\/]reader[\\/](?:Lazy)?PlantUML(?:Diagram|Block)\.tsx)/i;
  return assertModulesStayLazy("assert-mermaid-lazy", [
    { label: "mermaid", modulePattern: mermaidModule },
    { label: "plantuml", modulePattern: plantumlModule },
  ]);
}

function assertStartupAssetsStayLazy(): Plugin {
  return assertModulesStayLazy("assert-startup-assets-lazy", [
    {
      label: "katex",
      modulePattern: /node_modules[\\/](?:katex|rehype-katex|remark-math)[\\/]/i,
    },
    {
      label: "highlight.js",
      modulePattern: /node_modules[\\/]highlight\.js[\\/]/i,
    },
  ]);
}

export default defineConfig(async () => ({
  plugins: [
    react(),
    tailwindcss(),
    assertMermaidStaysLazy(),
    assertStartupAssetsStayLazy(),
    ViteImageOptimizer({
      png: { quality: 80 },
      jpeg: { quality: 80 },
      jpg: { quality: 80 },
      webp: {
        lossless: true,
      },
      svg: {
        multipass: true,
        plugins: [
          { name: "removeViewBox", active: false },
          { name: "removeEmptyAttrs", active: true },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;

          if (
            id.includes("/node_modules/react/") ||
            id.includes("/node_modules/react-dom/") ||
            id.includes("/node_modules/scheduler/")
          ) {
            return "react-vendor";
          }

          // mermaid / @mermaid-js / cytoscape / dagre-d3-es / d3 不在此归组：
          // 它们只经动态 import 进入入口，手动归组会让 Rollup 把入口共享的
          // lodash-es 与 preload helper 并进该分块，反而变成启动即加载。
          // 交给 Rollup 按动态导入自动拆成异步分块，由 assertMermaidStaysLazy 兜底。

          // 数学运行时整体归入 katex 异步分块：若把 rehype-katex / remark-math
          // 留在 markdown 静态分块，它们对 katex 的静态 import 会把入口也静态拉向 katex。
          if (
            id.includes("/node_modules/katex/") ||
            id.includes("/node_modules/rehype-katex/") ||
            id.includes("/node_modules/remark-math/") ||
            id.includes("/node_modules/mdast-util-math/") ||
            id.includes("/node_modules/micromark-extension-math/")
          ) {
            return "katex";
          }

          if (
            id.includes("/node_modules/react-markdown/") ||
            id.includes("/node_modules/remark-") ||
            id.includes("/node_modules/rehype-") ||
            id.includes("/node_modules/unified/") ||
            id.includes("/node_modules/micromark") ||
            id.includes("/node_modules/mdast-") ||
            id.includes("/node_modules/hast-")
          ) {
            return "markdown";
          }

          if (id.includes("/node_modules/highlight.js/")) {
            return "highlight";
          }

          if (id.includes("/node_modules/@tauri-apps/")) {
            return "tauri";
          }
        },
      },
    },
    // mermaid 运行时不再手动合并成单个 ~9MB 分块，改由 Rollup 自动拆成多个
    // 异步分块（最大约 3.6MB，来自 PlantUML 相关 chunk）；保留较高警告线消除噪音。
    chunkSizeWarningLimit: 8500,
  },
  clearScreen: false,
  server: {
    // 三项目并存的分区：Avalon 5173（不动，工具链都按它写）· ErgeMD 5273 · AIVault 1421。
    // HMR 原来也用 1421，与 AIVault 主端口撞车，移到 1422。
    port: 5273,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1422,
        }
      : undefined,
    watch: {
      ignored: [
        "**/src-tauri/**",
        "**/*.md",
        "**/*.markdown",
        "**/*.mdx",
      ],
    },
  },
}));
