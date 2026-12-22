import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { existsSync, readFileSync } from "node:fs";
import path from "path";
import { defineConfig, type Plugin } from "vite";
import { ViteImageOptimizer } from "vite-plugin-image-optimizer";

const host = process.env.TAURI_DEV_HOST;

/**
 * 构建期断言：mermaid 运行时必须保持懒加载。
 *
 * 曾把 mermaid / @mermaid-js / cytoscape / dagre-d3-es / d3 合并进单个分块，
 * Rollup 会把入口同样静态需要的 lodash-es 与 Vite preload helper 并进该分块，
 * 导致入口静态 import 整个 ~9MB 分块、index.html 也预加载它，
 * 欢迎页就解析执行，渲染进程多占约 60–90MB。
 */
function assertMermaidStaysLazy(): Plugin {
  const mermaidModule =
    /node_modules[\\/](?:mermaid|@mermaid-js|cytoscape|dagre-d3-es|d3(?:-[a-z0-9-]+)?)[\\/]/i;

  return {
    name: "ergemd:assert-mermaid-lazy",
    apply: "build",
    writeBundle(options, bundle) {
      const chunks = Object.values(bundle).filter(
        (item) => item.type === "chunk",
      );
      const mermaidFiles = new Set(
        chunks
          .filter((chunk) =>
            chunk.moduleIds.some((id) => mermaidModule.test(id)),
          )
          .map((chunk) => chunk.fileName),
      );
      const errors: string[] = [];

      if (mermaidFiles.size === 0) {
        errors.push("未在构建产物中找到 mermaid 运行时，断言规则可能已失效");
      }

      // 从入口沿静态 import 走一遍：能走到的分块都会随启动一起加载执行
      const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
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
      mermaidFiles.forEach((file) => {
        if (staticReachable.has(file)) {
          errors.push(`入口静态可达 mermaid 分块 ${file}，会随启动一起加载执行`);
        }
      });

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
      mermaidFiles.forEach((file) => {
        const name = file.replace(/^assets\//, "");
        if (refs.some((ref) => ref === name)) {
          errors.push(`index.html 预加载/引用了 mermaid 分块 ${file}`);
        }
      });

      if (errors.length > 0) {
        throw new Error(
          `[ergemd:assert-mermaid-lazy] mermaid 必须保持懒加载：\n- ${errors.join("\n- ")}`,
        );
      }
    },
  };
}

export default defineConfig(async () => ({
  plugins: [
    react(),
    tailwindcss(),
    assertMermaidStaysLazy(),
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

          if (id.includes("/node_modules/katex/")) {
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
