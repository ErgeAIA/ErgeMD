---
title: 维持 Tauri + 按需 Rust 化重计算的深入方案（ErgeMD）
date: 2026-12-22
status: 设计调研（本阶段未修改生产代码）
based_on: docs/research/2026-12-22-winc-native-ui-assessment.md
---

# 0. 结论摘要

**方向确认**：维持 Tauri + React/WebView2 架构，不迁移原生 UI；单进程目标放弃，转向“在 Tauri 内把内存/卡顿压下来”。

**本阶段最重要的发现**：ErgeMD 0.7.3 在 100MB Markdown 场景渲染进程 908 MB 私有内存、打开到 FCP 之前存在多处**同一份全文被反复复制/全量重算**的 JS 热路径；这些不是 WebView2 固定成本，前端优化 + 少量 Rust 命令即可先拿到大部分收益：

1. **Rust 已经算了字数，前端却忽略并重算**：`read_file` 返回 `word_count`（`src-tauri/src/commands/mod.rs:64-75`），前端 `App.tsx:141` 只声明了类型，从未读取；`App.tsx:392-395` 每次 `currentContent` 变化都用 JS 正则重算（`src/utils/wordCount.ts:12-34`）。本机 Node 22 对 100MB 文本实测：**1175.6 ms**，期间构造全文匹配数组与全文替换副本。且 Rust 与 JS 的字数口径并不一致（见 §7.4），切换前必须先对齐语义。
2. **全文按行 split 被反复执行且部分数组被长期持有**：
   - `App.tsx:373` 为了判断是否虚拟模式执行 `currentContent.split(/\r?\n/).length`；
   - `ReadingArea.tsx:51-54` 的 `useMemo` 再 split 一次（另 `:95,:126` 小文档路径还会 split）；
   - `VirtualMarkdownView.tsx:42-43` 再 split 一次，且 `useMemo` 把整个行数组留在 hook 内存中，实际只用了 `.length`；
   - `markdownBlocks.ts:971-974` 的 `parseMarkdownBlocksChunked` 又 split 一次，并把 `lines` 数组保存在闭包里供后续 chunk 解析；
   - `toc.ts:123` 小文档再 split。
   Node 实测 100MB 文本单次 `split(/\r?\n/)`：**172.7 ms、GC 后仍净增 79.0 MB**（2,820,063 行）；`countLines` 字符串扫描只有 **74.3 ms、0 MB 持续增量**。仅这一项可去掉数百 MB 级别的峰值/驻留。
3. **每个渲染块把完整 `raw` 再编码进 DOM 属性**：`MarkdownBlockView.tsx:114,136,156,173,197,214,716`、`LazyMermaidBlock.tsx:311`、`LazyPlantUMLBlock.tsx:311` 把 `encodeBlockDataRaw(block.raw, ...)`（`quickEditLines.ts:21-30`）写到 `data-raw`；导出模式会把**全量 blocks** 一次渲染进 DOM（`VirtualMarkdownView.tsx:250-259`），中文经 `encodeURIComponent` 会膨胀数倍，导出大文档时内存翻倍以上。
4. **快速编辑/保存整篇走 JS 复制 + 整篇 IPC**：`quickEditLines.ts:64-81` 每次替换都 split 全文再 join；`LazyMermaidBlock.tsx:54-104` / `LazyPlantUMLBlock.tsx` 用 `currentContent.replace` 生成整篇副本；`useQuickEdit.ts:144-176` 把整篇新内容通过 `write_file` 传回 Rust。100MB 文档改一段代价极高。
5. **仍有无需 Rust 的启动优化**：安装版 0.7.3 仍加载 8996 KB mermaid（本地 `vite.config.ts` 已修待发版）；KaTeX（512 KB）与 highlight.js（113 KB，25 种语言静态注册，`CodeBlock.tsx:7-61`）仍首屏静态加载；`highlightCache`（`CodeBlock.tsx:63-78`）无上限；`main.tsx:10` 全量引入 KaTeX CSS。

**推荐落地顺序**（默认方案，等待你确认后实施）：

- **Phase 0（验证）**：把本次测量脚本固化并加 10MB/100MB 场景 + 长任务采样，记录基线；不先改代码。
- **Phase 1（纯前端快赢，低风险）**：去掉重复 split 与 JS 重算字数（统一改用 Rust 返回/或 Rust 新命令，先对齐口径）、移除 `VirtualMarkdownView` 持有行数组、限制 `highlightCache`、按需懒加载 KaTeX/highlight、发版包含 mermaid 懒加载修复；补齐测试与构建断言。
- **Phase 2（Rust 文档会话 MVP，主要收益）**：Rust 持有文档文本与行索引，前端不再接收 100MB 整串；分页读取行/块、Rust 内做字数/行数/当前文档搜索/按行范围编辑写回；先覆盖大文档阈值以上（feature flag），再推广全部文档。
- **Phase 3（按 profiling 决定）**：块解析是否迁 Rust 或先放 Web Worker；导出（HTML/PDF/DOCX）是否流式分页；工作区全文搜索（若需要）；保持导出“屏幕投影单一管线”的既有决策（`docs/agents/decision-log.md:127-128`）。

**明确不做**：把完整 Markdown AST/插件链迁 Rust（与 remark/rehype/Obsidian/QuickEdit 行号语义高耦合）、把 HTML/PDF/DOCX 导出改成独立 Rust 渲染器（违反既有决策且回归面大）、迁移 UI 到原生 Rust（上一份报告已评估）、引入新依赖/改 CI 配置（需按红线另行确认）。

---

# 1. 边界与已有约定（必须先对齐）

来自 `docs/agents/decision-log.md` 与源码的既有约束：

| 约定 | 来源 | 对本方案的影响 |
| --- | --- | --- |
| 导出统一走 DOM 快照单一管线（HTML/PDF/章节导出同源），禁止再实现独立 Markdown→HTML 管线 | `decision-log.md:127-128` | Rust 化导出只能在“DOM 投影”之前/之后做辅助，不新建第二条渲染真相 |
| 大文档（≥ virtualThreshold）跳过 extractTOC，虚拟模式 TOC 由块解析器单一来源 | DEC-031 `decision-log.md:149-153` | Rust 文档会话必须保持 TOC 与块解析同源，不能引入第三套标题检测 |
| Tab 按需常驻（活动 + 固定 + 最近 3 个） | DEC-032 `decision-log.md:157-163` | Rust 文档会话的生命周期需与常驻 Tab 生命周期绑定，防止 Rust 侧文档缓存无限增长 |
| Mermaid 动态加载、dagre+classic 钉定 | DEC-033 `decision-log.md:165-171` | 懒加载修复须保持这些初始化语义不变 |
| 侧边栏按目录懒加载；单次 IPC ≤1000 条（`commands/mod.rs:148` 注释引用；DEC-045 `decision-log.md:217`） | `commands/mod.rs:148-152`、`decision-log.md:217` | 新 Rust API 必须分页，响应条目数 ≤1000；不能整棵/整篇回传 |
| 性能档位“自动为默认”，只调性能参数 | DEC-048 `decision-log.md:238-244` | 若引入“Rust 文档会话”开关，应作为实现细节而非新用户档位（见 §9 待确认） |
| 依赖引入/配置修改（lint/format/CI/构建）需按红线确认 | 用户规则 | 本方案默认只用现有依赖 + 标准库；任何新 crate（如 `memchr`/`ropey`/`regex`）需单独立项确认 |

---

# 2. 现状热路径审计

## 2.1 已测基线（详见上一份报告与同目录证据）

- 测试机：AMD Ryzen 7 9700X / 31.1 GB / Windows 11 26300；ErgeMD 已安装 0.7.3；测试文档 `large.md` ≈100 MB。
- 进程/内存（`measure.ps1`）：任意场景固定 7 进程；打开 100 MB 文档合计 1087.1 MB 私有 / 1300.2 MB 工作集，其中 **WebView2 renderer 908.0 MB 私有 / 965.5 MB 工作集**；`ergemd.exe` 仅 9.9 MB 私有。
- 首帧（CDP）：`small.md` FCP 683 ms（first-paint 663 ms）；首屏仍加载 `mermaid-UoFJrgJl.js` 8996 KB（安装版旧构建）。
- 对照 Winc 0.3.1030（上一份报告）：空闲 1 进程 21.3 MB 私有；100MB 文件 `winc.exe` 24.0 MB 私有。**结论不变：Tauri 内优化到不了 Winc 量级，但可显著缩小差距。**

## 2.2 新增 JS 微基准（100 MB 文本，Node 22，见 `evidence/2026-12-22/jscost.mjs`）

| 操作 | 耗时 | 备注 |
| --- | --- | --- |
| 读入文本 | — | 104,857,813 字符；JS 堆占用约 200 MB（V8 表示形式） |
| `content.split(/\r?\n/)` | 172.7 ms | GC 后净驻留 +79.0 MB；得到 2,820,063 行 |
| `countLines`（逐字符扫描） | 74.3 ms | 净驻留 0 MB（不建数组） |
| `countWords`（现有 JS 实现：正则 match + replace + match） | 1175.6 ms | GC 后净驻留归零，但**执行期峰值**会同时持有匹配数组与全文替换副本 |
| `encodeURIComponent(100KB)` | 0.4 ms | 单块不慢，但全量块编码后常驻 DOM 属性会放大体积 |

> Node V8 与 WebView2 V8 版本/堆参数不同，数值仅作量级参考；但代码路径与调用次数是确定的。

## 2.3 打开文档 → 渲染 → 搜索 → 编辑 → 导出的调用链与问题点

### (1) 打开与读取

| 步骤 | 位置 | 问题 |
| --- | --- | --- |
| 前端调用 `read_file` | `src/App.tsx:144`（返回类型声明见 `:137-143`） | 返回 `{content, word_count, encoding, had_errors}`；**`content` 整串经 JSON IPC 传回**（100 MB 文本在 Rust 序列化、WebView JSON 解析分别复制/转义）；Rust 中 `fs::read` 与解码/计数在 async command 里同步执行（`commands/mod.rs:64-75`） |
| Rust 已计算 word_count | `commands/mod.rs:68`、`count_words:362-370` | 前端原型声明了 `word_count: number`（`App.tsx:141`）但从未消费 |
| 文件路径校验、mtime | `App.tsx:146-152`、`commands/mod.rs:85-97` | 读一次文件发两次 IPC（read_file + get_file_mtime）；可合并 |

### (2) 行数统计与全文 split 的多次复制

| 位置 | 代码 | 影响 |
| --- | --- | --- |
| `src/App.tsx:366-383` | `currentContent.split(/\r?\n/).length` → 判断虚拟阈值；小文档再 `extractTOC`（其内部 `toc.ts:123` 又 split） | 每次内容变化（含 quick edit）都全文 split；即使大文档也会先 split 一遍 |
| `src/components/reader/ReadingArea.tsx:51-54` | `useMemo(() => content.split(/\r?\n/).length, [content])`；`:95`/`:126` 小文档滚动回调里再 split | 与 App 重复；滚动回调中的 split 虽然只在小文档路径执行，但逻辑上每次滚动都可能复制整篇 |
| `src/components/reader/VirtualMarkdownView.tsx:42-43` | `const lines = useMemo(() => content.split(/\r?\n/), [content]); const totalLines = lines.length;` | **`lines` 数组除 `.length` 外未被使用**，却随组件存在被持有；`parseMarkdownBlocksChunked` 内部还会再 split 并保留另一份 `lines`（`markdownBlocks.ts:971-1028`） |
| `src/utils/markdownBlocks.ts:971-974` | `const lines = markdown.split(/\r?\n/)`；`docFingerprint = lines.length + lines.reduce(...)` | 第一帧之前就完成 100MB 全文 split + 全量 reduce 指纹；`lines` 作为闭包状态保留供后续 chunk 使用 |
| `src/hooks/useAutoConfig.ts:27-34` | 换文档时 `countLines(currentContent)` 全量扫描 | 100MB 74ms 主线程阻塞；可用 Rust 返回的 line_count 替代 |

### (3) 字数统计

- `src/App.tsx:392-395`：`useMemo(() => countWords(currentContent), [currentContent])`。
- `src/utils/wordCount.ts:12-34`：正则匹配 CJK（分配匹配数组）→ `replace` 生成去 CJK 全文副本 → 正则匹配英文词（再分配数组）。
- 调用时机：每次 `currentContent` 改变（打开文件、QuickEdit 保存、Mermaid/PlantUML 编辑保存）都会在主线程同步跑一遍。
- **口径差异（必须先对齐）**：
  - Rust `count_words`（`commands/mod.rs:362-370`）：CJK 字符数 + `split_whitespace()` 中不含 CJK 的 token 数；连字符 `foo-bar` 算 1，标点/符号不计；CJK 范围含 `F900-FAFF`。
  - JS `countWords`（`wordCount.ts:18-31`）：CJK 正则含 `\u3000-\u303f`、`\uff00-\uffef` 但**不含 `F900-FAFF`**；英文按 `[a-zA-Z0-9]+` 连续匹配，`foo-bar` 算 2，数字串算 1。
  - 直接改用 Rust 返回值会改变部分文档显示字数 → 需要决定统一口径，并加跨语言测试（见 §7.4）。

### (4) 块解析与渲染

| 位置 | 代码/行为 | 问题 |
| --- | --- | --- |
| `src/utils/markdownBlocks.ts:132-138` | `parseMarkdownBlocks` 单条缓存（`lastInput/lastResult`） | 仅缓存最近一次全文；搜索/导出/其他路径换输入即失效 |
| `src/utils/markdownBlocks.ts:520-553, 940-947` | `CHUNK_PARSE_CACHE` 上限 50 个 chunk 缓存 | 缓存块内含 `raw`（全文切片）——缓存命中可省时间，但驻留量随访问 chunk 数增长；需评估上限与内存预算 |
| `src/components/reader/VirtualMarkdownView.tsx:55-97` | 非分块：`useEffect` 内同步 `parseMarkdownBlocks(content)`；分块：`parseMarkdownBlocksChunked` 初始同步解析前 `initialParseLines` 行，之后滚动到末尾 5 个 block 时 `requestAnimationFrame` 内解析下一 chunk | 初始解析与后续 chunk 都在主线程；100MB 时初始 chunk 大小取决于性能档（如低档预设 `readerConfig.ts:103-106`：`initialParseLines: 5000`、`chunkSize: 20000`），单 chunk 解析仍会卡 UI |
| `src/components/reader/SearchBar.tsx:230-257` | 虚拟模式下搜索：首次对 `currentContent` 全量 `parseMarkdownBlocks(currentContent)`，再遍历所有 block 的 `raw.toLowerCase()` 找匹配 | 大文档首次搜索会再全量解析 + 全文小写复制；与 chunked 解析状态重复 |
| `src/components/reader/VirtualMarkdownView.tsx:100-103, 250-259` | 导出模式 `exportParse = parseMarkdownBlocks(content)` 全量解析并渲染**所有** blocks | 大文档导出同时存在 chunked 状态 + 全量 parse + 全量 DOM + `data-raw` 编码副本 |
| `src/components/reader/MarkdownBlockView.tsx:114,136,156,173,197,214,716`；`LazyMermaidBlock.tsx:311`；`LazyPlantUMLBlock.tsx:311` | 每个块 DOM 挂 `data-raw={encodeBlockDataRaw(block.raw, ...)}` | DOM 中保存一份编码后的原始块文本；导出全量块时相当于整篇文档的第二/第三副本（中文百分比编码膨胀 3–9 倍） |

### (5) 快速编辑 / 写回

| 位置 | 行为 | 问题 |
| --- | --- | --- |
| `src/utils/quickEditLines.ts:21-30` | `encodeURIComponent("start|end|raw")` | 同上，整块 raw 编码进 DOM |
| `src/utils/quickEditLines.ts:64-81` | `replaceLinesByRange`：`content.split("\n")` → slice → join | 每次编辑创建 3 份大字符串/数组，100MB 文档一次段落编辑代价巨大 |
| `src/components/reader/LazyMermaidBlock.tsx:84-104`、`LazyPlantUMLBlock.tsx:84-104` 同构 | 编辑保存：`currentContent.replace(raw, newRaw)` 生成整篇新字符串，再 `updateContent` | 整篇复制 + 重新触发 React 全链路（含重复 split/字数统计） |
| `src/hooks/useQuickEdit.ts:153-176` | 保存：`invoke("write_file", { path, content: newContent })`（`:171`） | 把整篇新内容再经 IPC JSON 传给 Rust 写盘 |

### (6) 启动加载的静态资源

| 位置 | 事实 | 可优化点 |
| --- | --- | --- |
| `dist` / CDP 资源（已安装 0.7.3） | 首屏加载 mermaid 8996 KB、markdown 575 KB、katex 512 KB、highlight 113 KB、index 397 KB、react-vendor 188 KB、tauri 20 KB | mermaid 已在本地 `vite.config.ts` 修复待发版；KaTeX/KaTeX CSS（`main.tsx:10`）与 highlight.js（`CodeBlock.tsx:7-61` 25 语言静态注册）仍可延后 |
| `MarkdownBlockView.tsx:6,65-72` | `rehypeKatex` 静态导入，与 ReactMarkdown 插件表一同在模块加载时求值 | 可改为按需/异步加载数学插件，或拆分数学块为懒组件（需验证 react-markdown 插件异步方案，避免破坏首次含公式渲染时序） |
| `CodeBlock.tsx:105-129` | 已有视口 IntersectionObserver 懒高亮 | 但 `hljs` 和 25 个语言包仍在模块顶层静态 import；可把 `import hljs + languages` 延到首次需要高亮时 |
| `CodeBlock.tsx:63-78` | `highlightCache = new Map<string,string>()` 无上限 | 长时间编辑不同代码块会持续增长；应加容量上限/LRU（例如 200–500 条） |
| `src-tauri/src/commands/fonts.rs:128-175` | 字体枚举使用 `spawn_blocking`（正例） | `read_file`/`write_file` 等阻塞 IO 也应采用同模式（或 async fs），避免阻塞 tokio worker |
| `src-tauri/src/commands/pdf.rs:32-65` | PDF 导出会临时 `WebviewWindowBuilder::new` 隐藏窗口并等待渲染后 `PrintToPdf` | 导出时会额外起一个 WebView2 窗口/进程；这属于导出瞬时开销，非空闲基线，保持现有单一导出管线决策 |

---

# 3. 100MB 渲染进程 908 MB 的可能构成（推断，需实验验证）

按代码路径估算（不是精确归因）：

1. 文档字符串本体：100MB ASCII，在 V8 中约 200MB 堆占用（Node 实测）。
2. 多次全文 `split(/\r?\n/)`：每次 ~79MB 净驻留；其中 `VirtualMarkdownView` 的 `lines` + chunked 解析闭包的 `lines` 至少两份常驻（~158MB），App/ReadingArea 的临时 split 在打开阶段叠加峰值。
3. 字数统计：执行期构造 CJK 匹配数组（每个 CJK 字符一个元素）与全文 replace 副本，100MB 混合文本可能瞬时再增数百 MB；耗时 1.17s 阻塞主线程。
4. blocks 数组：每个 block 的 `raw` 拼接自对应行，chunked 解析推进后整篇文档再次以 block 字符串集合存在（约 100MB+ 字符存储）；`CHUNK_PARSE_CACHE` 还可能缓存最多 50 个 chunk 的 blocks。
5. DOM 与 React 树：虚拟列表只渲染视口附近，但预览/导出模式下全量渲染；`data-raw` 属性保存编码后的 raw 文本；Mermaid/KaTeX SVG 与 CSS。
6. WebView2/V8 自身堆和固定开销（对照空载/小文档 ~180–390MB）。

> 结论：**不先验证每项占比就动手迁 Rust，可能优化错地方。** Phase 0 应通过分步停用/替换实验确认哪一项主导（见 §7.2）。

---

# 4. 候选优化与迁移矩阵

评分维度：用户收益（内存/卡顿/启动）、实现成本（改动面/风险）、是否必须改 Rust、是否引入依赖、与既有决策冲突。

| 候选 | 类型 | 预期收益 | 成本/风险 | 依赖/Rust 需求 | 建议 |
| --- | --- | --- | --- | --- | --- |
| C1 发版包含 mermaid 懒加载修复（本地已完成） | 前端构建 | 启动少下载/执行 8.8MB script，预计降低启动时渲染内存 | 低（待发布/验证） | 无 | **立即纳入下一版** |
| C2 所有 `split(/\r?\n/).length` 改 `countLines`（App/ReadingArea/useAutoConfig/Virtual 持数组） | 前端 | 打开 100MB 文档去掉多次 split，预计减少数百 MB 峰值/驻留 | 低；注意空串语义（`split` 空串为 1，`countLines` 为 0，现有调用点均对空内容有前置判断，需要测试覆盖） | 无 | **Phase 1 首选** |
| C3 统一字数：用 Rust 的 CPU 高效实现或复用 `read_file.word_count`，但先对齐口径 | 前端 + Rust | 去掉 1.18s/次的主线程重算与瞬时大分配 | 中：口径差异需对齐；QuickEdit 后需更新 wordCount | 需 Rust `count_words` 口径对齐/测试，或前端用增量方式更新 | **Phase 1/2 必做** |
| C4 `highlightCache` 加上限；`data-raw` 改用 block id 引用或导出时不写 `data-raw` | 前端 | 降低长时间编辑缓存增长；降低大文档/导出 DOM 内存 | 低-中：data-raw 消费方（QuickEdit/右键菜单）需同步改 | 无 | **分两步：C4a 缓存上限 Phase 1；C4b data-raw 重构 Phase 2** |
| C5 KaTeX / highlight.js 按需加载 | 前端构建 | 首屏少 512KB + 113KB 解析/执行 + KaTeX CSS 处理 | 中：需处理首次含公式/代码块渲染时序、CSS 字体加载 | 无（不改依赖） | **Phase 1 实验性验证后做** |
| C6 Rust `read_file` 增加 `line_count`；`fs::read/decode/count` 放 `spawn_blocking`；合并 `get_file_mtime` | Rust | 前端不必扫全文行数；避免阻塞 tokio；少一次 IPC | 低 | 无新依赖 | **Phase 1/2** |
| C7 **Rust 文档会话（Document Engine）**：Rust 持有内容/行索引，分页提供行/块/搜索，范围编辑写回 | 架构 | 消除前端整串 100MB + 全文 split + blocks raw 全量 + 整串 IPC；大文档内存/卡顿主要解法 | 高：影响读取、虚拟滚动、搜索、QuickEdit、导出、Tab 生命周期、文件变更检测 | Rust 标准库即可起步；若用 ropey/memchr/regex 需确认 | **Phase 2 主线** |
| C8 块解析迁 Rust 或用 Web Worker | 解析性能 | 若 profiling 显示 block parser 主线程卡顿，可缓解 | 迁 Rust 高 parity 风险；Web Worker 中低（需把解析器纯化/序列化 blocks） | Worker 无新依赖；Rust 解析需大量 golden tests | **先 Phase 0/1 测；若仍卡再评估；优先级低于 C7** |
| C9 当前文档搜索迁 Rust | 搜索性能 | 去掉 SearchBar 首次全量 parse + 全文小写；大文档搜索不卡 | 中：需定义返回结构（块索引/行号）、命中高亮仍走 DOM；依赖 C7 更自然 | 无新依赖（简单子串搜索） | **并入 Phase 2（C7）** |
| C10 导出大文档流式化（按页渲染/或限制/提示） | 导出内存 | 避免全量 DOM + data-raw 编码导致的内存峰值 | 中高：导出必须保持“所见即所得”单一管线；需产品确认大文档导出策略 | 依赖 C7 的分页 blocks；DOCX 还依赖 `markdown-docx` JS | **已完成（DEC-056）：实测 1MB/2.8 万行峰值 817.8MB、5MB/14 万行峰值 2.77GB/32.5s；采用 15,000 行整篇导出容量护栏，超限 Toast 中止** |
| C11 工作区全文搜索（目前只有 Rust 文件名搜索 `commands/mod.rs:294-360`） | 新能力/性能 | 可用 Rust 增量索引，避免前端全读 | 中: 需产品需求、忽略规则、取消/分页 | 可能需要忽略/索引库；无现成需求 | **仅当产品需要时** |
| C12 独立 Rust Markdown/HTML 导出或重写亮点高亮/语法引擎 | 大改 | 理论启动/内存 | 高：与现有主题/DOM/导出决策冲突 | 违反 `decision-log.md:127-128` | **不建议** |
| C13 原生 Rust UI（Winc 路线） | 重写 | 1 进程 | 极大 | — | **已否决方向**，除非产品需求变化 |

---

# 5. Rust 文档会话（Document Engine）设计草案（Phase 2）

目标：**把“整篇文本 + 全文扫描”从前端 JS 移到 Rust，前端只拿分页视图 + 必要元数据**；渲染仍由 React + react-markdown 负责，保持视觉/主题/插件链不变。

## 5.1 数据流

```
[打开文件]
React invoke("open_document", {path})
   └─ Rust: spawn_blocking(read bytes + decode + line index + word_count + line_count + version)
      返回 DocumentMeta { doc_id, path, encoding, had_errors, word_count, line_count, byte_len, version }
React 不持有整篇字符串；只保存 doc_id/meta 和已加载的块页

[阅读/滚动]
VirtualMarkdownView 请求跨页:
  invoke("read_document_lines", { doc_id, start_line, limit })  // limit ≤ 上限，响应 ≤ 1000 条/约 1MB
   └─ Rust: 从 line_starts 切片返回 [String] 或 { lines, ... }
  JS 侧现有块解析器按 chunk 解析这些行（保持 markdownBlocks.ts 语义）
  或（后续优化）Rust 直接返回已解析 blocks 页（见 §5.5 决策点）

[搜索]
SearchBar 调用 invoke("search_document", { doc_id, query, cursor, limit })
   └─ Rust: 返回匹配行范围/块范围分页，前端滚动并 DOM 高亮

[快速编辑/保存]
QuickEdit 调 invoke("replace_document_lines", { doc_id, start_line, end_line, replacement })
   └─ Rust: 在持有文本中替换行范围 + 写盘 + 更新 line_starts/stats/version
      返回 { word_count, line_count, changed_range, version, ... }，前端局部更新内容缓存

[关闭/淘汰 Tab]
invoke("close_document", { doc_id })  ← 与 DEC-032 常驻 Tab 绑定
```

## 5.2 Rust 侧数据结构（建议起步实现，不引入新依赖）

```rust
struct Document {
    path: String,
    text: String,          // 解码后的全文（Rust 堆，替代 JS 副本）
    line_starts: Vec<usize>, // 每行起始字节偏移；2.8M 行约 22MB（usize）或 u32 约 11MB
    encoding: String,
    had_errors: bool,
    word_count: usize,
    line_count: usize,
    version: u64,          // 每次编辑/重载递增，用于前端缓存失效与并发取消
}

struct DocumentStore {
    next_id: u64,
    docs: HashMap<u64, Document>, // 或按 tab_id 映射
}
```

- `text.split_inclusive('\n')`/偏移索引构建行表一次遍历即可；按行切片 O(1) 定位、只复制请求页。
- 写盘前做路径校验（保持 `validate_path` 和可写扩展名白名单逻辑，避免绕过现有安全边界）。
- 所有文件 IO/编码/搜索走 `spawn_blocking`（参考 `commands/fonts.rs:128-175`）；Mutex 锁只保护短临界区，不跨 await/IO 持有。
- 文档关闭/切换时释放 `Document`；可加最大常驻文档数/字节数上限（与 DEC-032 的 Tab 上限一致；大文档优先按 LRU 淘汰）。

## 5.3 IPC 分页与上限

- 遵守既有“单次 IPC ≤1000 条”约定（`commands/mod.rs:148` 注释、DEC-045）：每次返回行数/块数/搜索结果条数均 ≤1000；单响应建议再加字节上限（例如 1–2 MB，可配置），超出则返回 `next_cursor`。
- 请求携带 `version`/`generation`；前端切换文档/快速滚动时旧请求用 token 丢弃；Rust 侧编辑使 version 递增，过期读取返回 `stale` 让前端重取。
- 不再把 100MB 内容作为 JSON 字段返回；`open_document` 只回元数据。
- 大文档导出/搜索等需要全量数据的路径：按页拉取（每页 ≤1000 块/行），不要一次性 `read_document_all`。

## 5.4 与前端现有模块的对接

| 现有模块 | Phase 2 改造方向 | 兼容性注意 |
| --- | --- | --- |
| `App.tsx readMarkdown` | 改为 `open_document` + 保存 `doc_id`/meta；不再 `openFile(content)` 整串；`word_count` 直接用 Rust 对齐后的值 | 多 Tab 常驻（DEC-032）需管理 doc_id 生命周期；文件外部变更用 mtime + `reload_document` |
| `ReadingArea` / `VirtualMarkdownView` | `lineCount` 用 meta；初始块/后续块通过 `read_document_lines` 分页取行后喂给现有 chunk 解析器（或在 §5.5 决定后由 Rust 返回 blocks） | 虚拟列表的 `estimateSize`、滚动位置恢复、导出模式需要重新核对 |
| `SearchBar` | 调 `search_document` 拿匹配范围/块索引；高亮仍走 DOM | 保持当前匹配计数/上一个下一个/大小写策略语义；加测试 |
| `useQuickEdit` / `LazyMermaidBlock` / `LazyPlantUMLBlock` | 用 `replace_document_lines` 替换/写盘；去掉整篇 `replace` 与 `write_file` 整串 IPC；更新 `blocks` 局部状态 | 行号 0-based 包含端点语义（`quickEditLines.ts:9`）必须 1:1 保持；Mermaid 块的 raw 差异需回归 |
| `data-raw` 属性 | 建议改为 `data-block-id` + 内存 map/注册表（或仅在非导出模式挂 raw），消除 DOM 全量副本；PM 决策 | 右键菜单/QuickEdit 定位逻辑（`ContextMenuImage.tsx:109-155` 等）需迁移并补测试 |
| 导出（`export.ts`/`exportPdf`/`exportDocx`） | 保持 DOM 单一管线；导出模式通过分页拉取 blocks 并渲染；PDF 仍由 Rust `PrintToPdf`（`commands/pdf.rs:32-65`）；DOCX 目前 `markdown-docx` 需要整篇文本，需改为分页拼接或流式/后续评估 | 不新增第二条渲染管线（`decision-log.md:127-128`）；大文档导出需先定义产品策略（警告/限制/流式） |
| `useAutoConfig` | `countLines` 用 meta.line_count；性能档位规则保持不变（DEC-048） | 自动档位输入从 `lines` 改传 meta 值即可 |
| 字数统计 | Rust 统一口径；QuickEdit 后由 Rust 返回新 `word_count` | 先对齐 `countWords` 与 `count_words` 语义并加跨语言测试 |

## 5.5 解析器归属决策（重要）

- **不建议一开始把块解析器迁 Rust**：`markdownBlocks.ts` 承载 frontmatter/代码围栏/数学块/Obsidian 预处理/引用定义/QuickEdit 行号映射等大量边界语义，且已有测试与 DEC-031 单源约束；移植到 Rust 后必须保证与 react-markdown/主题/右键编辑行为完全一致，成本远高于“Rust 持文本 + JS 解析页”。
- **推荐**：Phase 2 先用 Rust 文档会话 + JS 现有解析器处理分页行（每页行数上限 ≤1000，使单次解析不阻塞过长）；若 Phase 0/2 的 profiling 证明解析仍占主线程长任务，再按以下顺序二选一：
  1. **Web Worker**：把 `markdownBlocks.ts` 纯解析搬到 Worker，主线程只接收 blocks（结构化克隆/序列化成本需实测）；
  2. **Rust 解析器**：先做差量移植 + 现有 TS 测试语料双跑 golden test，逐类型上线，禁止一次性替换。
- 搜索/字数/行数不依赖块解析器，可先迁 Rust。

---

# 6. 分阶段执行清单（默认方案）

## Phase 0：基线与归因（不改业务代码）

1. 固化 `docs/research/evidence/2026-12-22/measure.ps1` 为可重复脚本（新增：10MB、100MB、含 Mermaid 文档；打开后 0/2/5/15 秒采样；CDP 读 renderer JS heap/DOM nodes/长任务）。
2. 用分步实验定位 908MB 构成：临时在本地构建中依次禁用（仅用于测，不进主干）：
   - a) 跳过 `countWords`（改用常量）→ 看 renderer 内存与打开耗时变化；
   - b) 跳过 `split(/\r?\n/)` 各调用点 → 看变化；
   - c) 跳过 `data-raw` / export 全量渲染（仅测导出场景）。
3. 产出基线表（小/中/大文档 × 冷启动 FCP / 峰值私有内存 / 稳态私有内存 / 主线程长任务），作为 Phase 1/2 验收对照。

## Phase 1：前端快赢 + 小 Rust 命令（低风险）

1. 发版前确认本地 mermaid 懒加载修复（`vite.config.ts` 已改，补充构建断言回归）。
2. 替换重复行数统计：
   - `App.tsx:373`、`ReadingArea.tsx:51-54`、`VirtualMarkdownView.tsx:42-43`、`useAutoConfig.ts:31` 改用 `countLines` 或 Rust line_count；
   - `VirtualMarkdownView` 删除仅用于 `.length` 的 `lines` 数组；
   - 小文档滚动回调（`ReadingArea:95,126`）改缓存的行数，不在滚动里 split。
3. 字数统一：
   - 对齐 Rust `count_words` 与 JS `countWords` 口径（见 §7.4），补双语/标点/连字符/CJK 扩展区/emoji 用例；
   - 前端优先使用 `read_file` 返回的 `word_count`（或新增只做计数的轻量命令），避免每次 content 变化主线程全量正则；
   - QuickEdit 保存后从 Rust 结果更新字数（或 Rust 范围编辑返回新 count）。
4. `read_file` 优化：`spawn_blocking` 包裹读+解码+计数；增加 `line_count`；评估合并 `read_file` 与 `get_file_mtime`。
5. `highlightCache` 加容量上限（简单 FIFO/LRU）。
6. KaTeX/highlight 懒加载：先做构建体积/首屏 FCP 对比实验，确认渲染时序（首次含公式文档、导出模式）后再上；保留构建期断言防止回退。
7. 更新/新增测试：`wordCount`、`autoConfig`、`markdownBlocks`、`QuickEdit` 行号等；运行 `pnpm test`、`pnpm test:rust`、`pnpm build`。

## Phase 2：Rust 文档会话 MVP（主要收益）

1. 新增 Rust `DocumentStore` 模块 + commands：`open_document`、`close_document`、`read_document_lines`、`replace_document_lines`、`search_document`（分页，≤1000 条/次）；所有阻塞操作 `spawn_blocking`；保持路径校验与写白名单。
2. 前端大文档路径（行数 ≥ 配置阈值，或统一）接入 `doc_id`：
   - `VirtualMarkdownView` 改为按页从 Rust 取行喂现有块解析器；不再调用 `read_file` 拿整串；
   - `SearchBar` 走 `search_document`（先保持高亮/跳转 DOM 逻辑）；
   - `useQuickEdit` / Mermaid / PlantUML 编辑走 `replace_document_lines`；
   - `App` 的 TOC/字数/autoConfig 用 Rust meta。
3. 生命周期与一致性：`DocId` 与常驻 Tab 绑定（DEC-032）；`version` 失效；外部修改通过 mtime 提示与 `reload_document`；关闭 Tab 释放文档。
4. 测试与灰度：
   - Rust 单测：行索引切片、范围替换（含 CRLF/LF/尾行/越界）、搜索大小写、字数口径；
   - 前端/集成：现有 433 项 vitest 全绿 + 新增大文档数据 mock 单测；`pnpm build`、`cargo test`；
   - 用环境变量/开发开关在本地 A/B 对比旧路径与新路径（不新增用户设置项，除非确认）。
5. 达成门禁后再决定是否把默认读取路径统一切换到文档会话（含小文档）；小文档可保留现有快路径以避免额外 IPC。

## Phase 3：根据数据决定

- 大文档导出：分页渲染/提示上限/流式导出策略；保持 DOM 单一管线和 `data-raw` 方案收口；
- 块解析：Web Worker vs Rust 解析器（以 Phase 0/2 数据为准）；
- 工作区全文搜索（如有需求）：Rust 增量索引；
- DOCX 导出：评估 `markdown-docx` 保持 JS 还是 Rust 化（需 parity 测试，单独决策）；
- 其他 WebView2/配置优化：仅在实测有收益且不影响稳定性的前提下评估（不建议默认改浏览器参数）。

---

# 7. 测试、验收与门禁设计

## 7.1 可量化预算（建议值，需用户确认）

以 Phase 0 实测为基线，建议把以下指标写进本地基准脚本（不引入遥测）：

| 指标 | 当前实测（0.7.3） | 建议目标（待确认） |
| --- | --- | --- |
| 空闲进程数 | 7 | 不追求降低（Tauri/WebView2 固定） |
| 打开 `small.md` 首屏 FCP | 683 ms | ≤ 400 ms（发版含 mermaid 懒加载 + KaTeX/highlight 懒加载后复测；如达不到则按实测调整） |
| 打开 `small.md` 总私有内存 | 407.3 MB | 比基线下降 ≥15% |
| 打开 `large.md` (100MB) renderer 私有内存 | 908.0 MB | ≤ 450 MB（Rust 文档会话后；需 Phase 2 实测确认可达性） |
| 打开 `large.md` 总私有内存 | 1087.1 MB | ≤ 650 MB |
| 大文档打开期间主线程最长任务 | 未测 | ≤ 200 ms（使用 PerformanceObserver longtask/CDP 采样） |
| 大文档搜索首次响应 | 未测 | ≤ 150 ms（Rust 搜索；失败则重新评估） |
| `read_file`/编辑 IPC 单次 payload | 可达 100MB | 单次 ≤ 1–2 MB、条目 ≤1000 |
| 字数目测偏差 | JS/Rust 两套口径 | 跨语言测试 0 差异（先定口径） |

> 阈值是为了让优化可验收，不是对用户的性能承诺；最终数值应在 Phase 0/1 后按可达成性确认。

## 7.2 验证方法（外部可复现）

- **进程/内存**：沿用 `measure.ps1`（Win32_Process 树 + Private/WorkingSet），每场景多次采样取中位数，记录命令与原始 JSON。
- **渲染指标**：CDP `Performance.getMetrics` / `Memory.getDOMCounters` / `performance.getEntriesByType('paint')` / `PerformanceObserver('longtask')`；扩展 `paint.mjs` 采集 15 秒滚动/搜索期间的最大长任务与 JS 堆。
- **Rust 单元/集成**：`cargo test`（`pnpm test:rust`）；新增文档会话用例与大数据生成（测试中构造 1–5MB 合成文本，避免仓库携带大文件）。
- **前端回归**：`pnpm test`（433+ 现有测试）、`pnpm lint`、`pnpm build`；新增测试覆盖行数/字数/替换/搜索。
- **构建断言**：沿用 `vite.config.ts` 的 `assertMermaidStaysLazy` 模式，按需增加“首屏不得预加载 KaTeX / highlight 分块”的断言（待 Phase 1 方案确定后加）。
- **对照实验**：同一台机器、同一文档、同一性能档位（强制 `configLevel=medium` 或 auto 下记录实际档位）；每次只改一个因素，保存原始 JSON。
- **验收门禁**：`pnpm check:agent-text`、`pnpm test:agent-contract` 必过（新增文档不得破坏活跃文档链接/合同）。

## 7.3 关键测试用例（推荐）

- 行数：空串、`\n` 结尾、CRLF、混合行尾、100 万行合成文本；对比 JS `countLines` 与 Rust `line_count`。
- 字数：中文/英文/数字/连字符/下划线/emoji/全角符号/CJK 扩展区（`F900-FAFF`）；JS 与 Rust 对齐后的期望值表。
- 范围编辑：首行/末行/整文替换/越界返回不变/CRLF 保留；写盘失败回滚或报错（不静默丢内容）。
- 搜索：大小写（当前 JS 是 `toLowerCase`，注意 Unicode/中文无影响）、重叠匹配策略（当前搜索 `from = idx + query.length` 不重叠）、跨页分页游标、无结果、超大结果上限。
- 文档会话生命周期：Tab 切换/关闭/常驻淘汰（DEC-032）、外部文件改动（mtime 变化提示）、重载。
- 回归：Mermaid/PlantUML/KaTeX/导出/QuickEdit 行号定位；主题与导出快照（如有）。

## 7.4 字数口径对齐决策（需先拍板）

两个候选：

1. **以现有 UI 口径为准（推荐）**：保留现网用户看到的 JS `countWords` 规则，把它等价移植到 Rust（CJK 字符数 + `[a-zA-Z0-9]+` 连续串计数），前端换用 Rust 结果；这样显示值不变，只是计算更快。需要接受 `foo-bar` 算 2、`F900-FAFF` 不计入 CJK 等既有行为。
2. **以 Rust 现有 `count_words` 为准**：改前端显示；可能影响用户对字数统计的既有预期（且当前 `read_file.word_count` 从未显示，说明 UI 一直是 JS 口径）。

推荐方案 1；同时把 `commands::count_words` 与前端 `wordCount.ts` 的差异写进测试，避免未来再漂移。

---

# 8. 风险与未决项

| 风险/未决 | 说明 | 缓解 |
| --- | --- | --- |
| Rust 文档会话改造面大 | 触及读取/搜索/编辑/导出/Tab 生命周期 | 先 Phase 1 量化收益；Phase 2 按大文档阈值灰度；保持旧路径可回退（开发开关） |
| 行号/块边界语义漂移 | Rust 行表与 JS split 的 CRLF/空串/末尾换行语义必须一致 | 跨语言一致性测试 + 合成边界用例；Rust 解析器暂不迁移 |
| IPC 序列化/分页成本 | 分页太碎会增加往返；太大违反 ≤1000 条/payload 约束 | 设页大小与字节上限，实测调优；搜索/行读取可批量预取 |
| 导出行为变化 | 大文档导出原先依赖全量 DOM + data-raw；流式化可能影响 PDF 分页/图表等待 | 已实测并采用 15,000 行整篇导出容量护栏（DEC-056）；保持单一 DOM 管线，流式/分章导出未纳入本轮 |
| 新依赖 | `memchr`/`ropey`/`regex`/`criterion` 等可能提升性能 | 默认标准库实现；需要引入时按红线单独确认（版本/许可证/收益数据） |
| 配置/CI 改动 | 新增测试脚本、构建断言可能涉及配置 | 只改必要项，按红线确认；先复用现有 scripts |
| Rust 线程/锁 | `DocumentStore` 锁竞争/长耗时持锁会卡命令 | 临界区只取偏移/元数据，IO/计算在锁外或用 Arc 快照；`spawn_blocking` |
| 平台差异 | Windows/macOS/Linux 文件换行、编码、路径校验 | Rust 命令复用现有 `decode_markdown_bytes`/`validate_path`；跨平台测试现有 Rust 测试覆盖 |

---

# 9. 需要你确认的问题

1. **实施范围**：是否现在就开始 Phase 1（纯前端 + 小 Rust 命令，低风险快赢）？Phase 2 Rust 文档会话是否立项，还是先只做 Phase 0 量化再决定？
2. **字数口径**：采用 §7.4 方案 1（保持界面现口径，Rust 等价实现）还是方案 2（统一到 Rust 现有口径）？
3. **验收目标**：§7.1 的内存/FCP/长任务目标是否作为本阶段门禁？若有具体产品目标（如“100MB 文档渲染进程 ≤400MB”）请给数值。
4. **大文档导出策略**：是否接受对超大文档导出提示/分页，还是必须保持全量一次导出？（影响 Phase 3/C10）
5. **依赖策略**：Rust 侧是否允许引入少量成熟 crate（如 `memchr`、`ropey`、`regex`）以简化/加速，还是先只用标准库 + 现有依赖？
6. **功能开关**：Phase 2 新读取路径是否先用开发环境变量/内部 flag 灰度，确认后再默认启用（不新增用户设置项）？
7. **工作区全文搜索**：是否在近期需求内？若否，C11 不纳入本阶段。

---

# 10. 证据清单与事实/推断/未知

## 10.1 证据文件（`docs/research/evidence/2026-12-22/`）

- `measure.ps1` / `measure-*.json`：ErgeMD 与 Winc 基线进程/内存。
- `paint.mjs`、`startup-proxy-raw.txt`：首绘代理指标与 CDP 输出。
- `jscost.mjs`、`jscost-output.txt`：本次新增的 100MB JS 微基准。
- 上一份报告：`docs/research/2026-12-22-winc-native-ui-assessment.md`。

## 10.2 事实 / 推断 / 未知

- **事实（源码可证）**：
  - `read_file` 已返回 `word_count`，前端未使用并重复用 JS 正则计算（`commands/mod.rs:64-75,362-370`；`App.tsx:141,392-395`；`wordCount.ts:12-34`）。
  - `split(/\r?\n/)` 多处重复，`VirtualMarkdownView` 持有未用的 `lines` 数组，`parseMarkdownBlocksChunked` 持有 `lines`（`VirtualMarkdownView.tsx:42-43`；`markdownBlocks.ts:971-1028`；`App.tsx:373`；`ReadingArea.tsx:51-54,95,126`）。
  - 每个渲染块写入 `data-raw` 编码副本（`MarkdownBlockView.tsx:114,136,156,173,197,214,716` 等）；导出模式全量渲染 blocks（`VirtualMarkdownView.tsx:250-259`）。
  - QuickEdit 使用整篇 split/join + `currentContent.replace` + `write_file` 整串 IPC（`quickEditLines.ts:64-81`；`useQuickEdit.ts:153-176`；`LazyMermaidBlock.tsx:84-104`）。
  - 首屏静态加载 KaTeX（512KB，`main.tsx:10`、`MarkdownBlockView.tsx:6,65-72`）与 highlight.js（113KB，`CodeBlock.tsx:7-61`）；`highlightCache` 无上限（`CodeBlock.tsx:63-78`）。
  - 既有决策：导出单一 DOM 管线、TOC 单一来源、常驻 Tab 上限、IPC≤1000 条、性能档位自动（`decision-log.md:127-128,149-153,157-163,217,238-244`）。
  - JS 微基准数值（Node 22）见 `jscost-output.txt`；ErgeMD 0.7.3 基线数值见 `measure-*.json`。
- **推断（待 Phase 0 实验验证）**：
  - 908MB renderer 内存由整串副本 + 多次 split/字数瞬时分配 + blocks/raw + DOM 共同导致；各因素占比尚未通过单变量实验拆分。
  - 去掉重复 split/字数重算可先降低大量峰值/打开耗时，但 WebView2 固定基线仍在。
  - Rust 文档会话可显著降低大文档渲染进程内存与打开卡顿，但收益幅度需实测；小文档额外 IPC 可能抵消收益，因此建议阈值分路径。
- **未知/待核实**：
  - Phase 1/2 优化后在 Windows 上的实际内存/FCP 数值。
  - 大文档导出（HTML/PDF/DOCX）内存峰值：已实测 HTML 全量导出（1MB 峰值 817.8MB、5MB 峰值 2.77GB）并按 DEC-056 落实 15,000 行容量护栏；流式/分章导出未实现。
  - Mermaid/PlantUML/KaTeX 首屏懒加载的渲染时序风险与导出模式兼容性（未实现验证）。
  - WebView2 在长时间多 Tab 会话下是否存在其他内存增长源（本次仅测冷启动场景）。
