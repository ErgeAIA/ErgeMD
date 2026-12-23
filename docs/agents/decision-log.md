---
title: Decision Log
type: decision-log
project: ErgeMD
updated: 2026-12-23
priority: higher-than-prd
description: >
  开发过程决策日志，优先级高于 PRD；冲突时以本文件最新条目为准并回写 PRD/ADR。
  只追加，不删除或改写历史。AI 在本文件新增或修改任何条目后，必须同步更新 frontmatter 的 updated 字段为当日日期（YYYY-MM-DD）。
---

# Decision Log

> 做出重要技术选择时在此追加记录。只追加，不删除或改写历史。
> 2026-12-08 起历史段（DEC-002~030）压缩为指针，明细走 git 历史；台账见 docs/agents/agents-changelog.md。
> **冲突时以本文件最新决策为准**。
> 格式：`## DEC-NNN: 标题`，新条目置顶，NNN 三位递增。
> 字段：`- **日期**：` / `- **背景**：` / `- **决策**：` / `- **验证**：`

---

## DEC-062: 按 critique F1–F6 收口编辑保存链路与编辑/对话框视觉

- **日期**：2026-12-23
- **背景**：impeccable critique 对本项目页面给出 24/40，列出 F1–F6：代码块保存空操作却弹成功 Toast；[globals.css](file:///d:/Workspace/Code/ErgeMD/src/styles/globals.css) 未分层 `* { margin:0; padding:0; box-sizing:border-box }` 覆盖 Tailwind v4 utilities 导致工具栏/按钮/输入框/Toast 内边距塌陷；QuickEdit 提示 11px、按钮 52×30、未保存与已同步同灰；链接/图片编辑只改本地状态不落盘；Link/Image 编辑模态青色渐变发光、`<h3>` 被 markdown-body 污染且 Link 未 portal；Mermaid/PlantUML 编辑工具栏 24.8px、按钮 28×20、预览 740px 超出 704px 卡片且编辑态 HoverHint 遮挡工具条。
- **决策**：
  - 删除全局未分层 `*` 重置（Tailwind Preflight 已在 `@layer base` 提供同义重置）；在 `globals.css` 新增 token 化的 `.editor-toolbar` / `.editor-action-btn` / `.editor-icon-btn` / `.edit-dialog-*`，工具栏 `min-height:44px; padding:8px 12px; flex-shrink:0`，按钮 36px（主按钮文字用 `--text-on-accent`），输入 38px，关闭 32px；提示/行号/状态文字改用 `--text-secondary` 避免浅色主题 4.17:1 对比不足，脏态与编辑徽标分别用 `color-mix` 将 `--accent-yellow` / `--accent-cyan` 以 55% 与 `--text-primary` 混合，14 套主题下最低对比分别为 5.00 / 4.81；SourceEditor 增加 `:focus-within` 焦点环，窄窗（≤960px）隐藏 `.editor-toolbar-hint`。Mermaid / PlantUML 编辑容器的编辑器与预览区设置 `flexShrink:0`，避免 `max-height` 下工具栏被压缩。
  - 新增 [blockEditSave.ts](file:///d:/Workspace/Code/ErgeMD/src/utils/blockEditSave.ts) 统一块编辑保存：大文档会话走 `replaceSessionLines`（会话中途消失时返回 `failed`），普通模式优先 `replaceLinesByRange` 再回退字符串替换，写盘后 `updateContent` 刷新；新增 [markdownSourceEdit.ts](file:///d:/Workspace/Code/ErgeMD/src/utils/markdownSourceEdit.ts) 提供围栏代码/链接/图片的源码替换（保留链接与图片 title，围栏替换保留原文件 CRLF/LF 行尾），并配 5 条单测。
  - [CodeBlock.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/CodeBlock.tsx) 接入真实保存；[MarkdownBlockView.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/MarkdownBlockView.tsx) 向代码块/链接/图片传入 `block.raw` 与行号范围，并在 `pre()` 中直接透传 CodeBlock 子节点，消除 `pre > div > pre` 非法嵌套（CodeBlock 自带容器与 `<pre>`）；[ContextMenuLink.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/ContextMenuLink.tsx) 与 [ContextMenuImage.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/ContextMenuImage.tsx) 保存前替换源码、失败保持弹窗并提示，图片区分 Markdown 源路径与解析后的 data URL。
  - [LinkEditModal.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/LinkEditModal.tsx) / [ImageEditModal.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/ImageEditModal.tsx) 重写为主题化 `.edit-dialog-*` 模态，支持异步保存中状态（仅 `true` 视为父级已接管关闭，其余结果恢复按钮）；标题改用 `div` 避免 `markdown-body h3` 污染，Link 模态与图片模态均 portal 到 `document.body`；`quickEdit.linkUpdated` 去掉“仅当前会话”。
  - [QuickEdit.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/QuickEdit.tsx)、[LazyMermaidBlock.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/LazyMermaidBlock.tsx)、[LazyPlantUMLBlock.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/LazyPlantUMLBlock.tsx) 统一使用编辑工具栏类与 36px 按钮；脏态显示琥珀色加粗 `● 未保存`。[MermaidDiagram.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/MermaidDiagram.tsx) 新增 `hideHint` / `fitWidth`，[PlantUMLDiagram.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/PlantUMLDiagram.tsx) 新增 `hideHint`；编辑预览 `margin:0; width:100%; max-width:100%`，外层限宽并独立 `overflow-x:auto`，编辑态 `data-hint` 移除，阅读态保留。
- **验证**（release 构建，WebView2 CDP，视口 900×640）：
  - F1：右键“编辑代码块”进入编辑器（工具栏 44px、按钮 62×36、首行号 37），追加注释保存后 Toast“保存成功”、编辑态关闭、磁盘文件与渲染 DOM 均出现 `// edited-in-cdp` 且围栏完整。
  - F3：QuickEdit 工具栏高 44px / padding `8px 12px`，badge 与 range 12px、状态 13px，按钮 60×36 / 13px；修改后出现高对比琥珀色加粗 `● 未保存`；窄窗 hint 折叠，Esc 关闭。
  - F4/F5：链接/图片模态直接挂 `document.body`，无渐变/发光，标题为 `div` 16px；输入框高 38px、内距 `0 12px`，关闭按钮 32×32，按钮 60×36；链接改为 `[链接已改](https://new.example)` 后文件与 DOM 同步更新，图片源码更新为 alt=新图、src=img2.png 后文件、alt 与图片加载（32px 宽）同步更新；两者均弹成功 Toast。
  - F6：Mermaid 编辑工具栏 44px（padding `8px 12px`）、按钮 60×36；预览容器 702px 宽、`.mermaid` 宽 668px、无 `data-hint`、`docOverflow=false`、预览右缘未超出 704px 卡片，阅读态仍保留“点击图表放大查看”；PlantUML 工具栏/按钮/预览限宽与 hint 移除同样通过。
  - 复审补丁：14 套主题对比度计算确认提示/行号/状态最低 4.68、脏态 5.00、徽标 4.81、主按钮 5.35，全部 ≥4.5；Mermaid/PlantUML 编辑容器不再压缩工具栏；围栏源码替换补 CRLF 回归测试。
  - 门禁：`tsc --noEmit`、vitest **481**（31 文件）通过；`pnpm lint` 0 errors / 47 既有 warnings；`pnpm build` 与 Tauri release 无 bundle 构建通过；`pnpm check:agent-text`、`pnpm test:agent-contract` 复核通过。v0.8.0 仍未打 tag/推送。

---

## DEC-061: 阅读态可选行号 + 分隔线恢复平滑渐变

- **日期**：2026-12-23
- **背景**：用户反馈两处：① Markdown 分隔线从连续渐变退化成三段色块；② 目前只有编辑态显示行号，希望设置中增加“显示行号”可选项，在阅读态也能看到行号（编辑态保持显示）。
- **分隔线根因与决策**：原实现用 `width="100%" height="2" viewBox="0 0 100 2" preserveAspectRatio="none"` 的透镜形 SVG 路径（`M0,1 Q50,0 100,1 Q50,2 0,1 Z`）填充 `linearGradient`。路径在 2px 高度内厚度只有 0–1px，且横向被拉伸 7 倍；Skia 在极薄路径下把覆盖率量化为左/中/右约 0.25/0.5/0.25 的三段，填充色随之呈现三段色块。决策：删除 SVG 透镜路径与 `useId` 渐变 id，`thematicBreak` 与 ReactMarkdown `hr()` 统一输出 `<hr>` + CSS 线性渐变 `linear-gradient(to right, var(--accent-cyan), var(--accent-purple))`，高度 1px、上下 margin 2em；同时更新 `.markdown-body hr` 规则，内联样式保证导出 HTML/PDF 同样连续。
- **行号决策**：
  - [ReadingSettings](file:///d:/Workspace/Code/ErgeMD/src/types/index.ts) 新增 `showLineNumbers: boolean`，默认 `false`；[settingsStore.ts](file:///d:/Workspace/Code/ErgeMD/src/stores/settingsStore.ts) 提供默认值，旧配置自动补齐。
  - [ReadingOptions.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/panels/ReadingOptions.tsx) 在“固定目录”下方增加“显示行号”选项；中英 i18n 增加 `settings.showLineNumbers`。两项设置统一使用 `ToggleSwitch`（`button role="switch"`，整行可点击切换，`aria-checked` 同步状态），替代原生勾选框。
  - [MarkdownView.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/MarkdownView.tsx) 与 [VirtualMarkdownView.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/VirtualMarkdownView.tsx) 在开启且非导出模式时，为非 `blank` 块渲染绝对定位的 `.markdown-line-number`（`block.startLine + 1`，真实源码行号，跳过空行）；[markdown.css](file:///d:/Workspace/Code/ErgeMD/src/styles/markdown.css) 定义行号栏样式（等宽、右对齐、`tabular-nums`、不可选中、位于内容左内边距内，不改变正文宽度和虚拟行测量）。
  - 编辑态 [SourceEditor.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/SourceEditor.tsx) 行号保持常显，不受设置影响；导出模式不输出行号。
- **验证**（release 构建）：
  - 分隔线：`hr-test.md` 暗色主题下 `.markdown-body hr` 计算背景为 `linear-gradient(to right, rgb(116, 128, 203), rgb(138, 118, 210))`；截图逐像素采样从 `(116,128,203)` 平滑变化到 `(137,119,210)`，三段突变消失。
  - 行号：默认关闭时 `.markdown-line-number` 数量为 0；开启后普通模式 4 个非空块显示 `1, 3, 5, 7`（文档真实行号，跳过 2/4/6 空行），行号右缘距正文 6px、不改变内容左缘 388px；虚拟列表模式首屏渲染 20 个行号（`1,3,5,7,15,17,...`，正确跳过 8–14 行的 Mermaid 块与其后空行），与块顶部对齐。
  - 门禁：`tsc`、`pnpm build`、Tauri release 无 bundle 构建通过；新增无测试文件，前端测试仍为 476 条；lint、文档契约与主题一致性门禁最终复核通过。

---

## DEC-060: 轻量编辑态改为原位源码编辑器 + 图表右键菜单 portal 定位

- **日期**：2026-12-23
- **背景**：用户对双击轻量编辑态不满意：编辑源码不清晰；虚拟列表下右键图表“编辑图表”菜单跑到右下角。参考 `D:\Workspace\Code\temp\Winc`（codegraph MCP）的 live preview：源码是唯一数据源，整篇直接排版渲染，非编辑块把 Markdown 语法折叠为渲染结果，光标进入叶子块时用 `reveal_with_defs` 原位展开源码并保留样式/行号，而不是替换成普通输入框。ErgeMD 保持双击入口，不引入新的编辑器依赖。
- **决策**：
  - 新增 [SourceEditor.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/SourceEditor.tsx)：透明 textarea 叠加高亮层 + 行号栏，统一等宽字体、固定行高、当前行行号高亮、横向滚动同步、Tab 缩进（两空格）、Ctrl+Enter 保存 / Esc 取消；支持 `startLine` 显示真实文档行号，按行数自适应高度并限制最大高度。
  - [quickEditLines.ts](file:///d:/Workspace/Code/ErgeMD/src/utils/quickEditLines.ts) 的行号是 0-based：普通块编辑态传入 `startLine + 1`，Mermaid / PlantUML 围栏编辑态传入 `startLine + 2`。
  - 新增 [sourceHighlight.ts](file:///d:/Workspace/Code/ErgeMD/src/utils/sourceHighlight.ts)：Markdown / 代码块复用现有懒加载 highlight.js；Mermaid 使用 `%%` 注释、关键字、箭头、数字着色，PlantUML 使用 `'` 行内注释、`@start/end`、`!` 指令、关键字、箭头、数字着色；所有片段先 HTML 转义。
  - [QuickEdit.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/QuickEdit.tsx) 从可拖拽裸 textarea 浮层改为与目标块对齐的源码编辑器卡片（Markdown 徽标、真实行号区间、同步状态、保存/取消）；[LazyMermaidBlock.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/LazyMermaidBlock.tsx)、[LazyPlantUMLBlock.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/LazyPlantUMLBlock.tsx) 与 [CodeBlock.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/CodeBlock.tsx) 编辑态统一使用 SourceEditor，并把工具栏改为顶部标题栏 + 操作按钮。
  - 图表右键菜单根因是虚拟行包装层带 `transform: translateY(...)`，成为内部 `position: fixed` 的包含块，`clientX/clientY` 被解释成相对行的坐标；[MermaidDiagram.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/MermaidDiagram.tsx) 与 [PlantUMLDiagram.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/PlantUMLDiagram.tsx) 的菜单和 `<SVGPreview>` 改用 `createPortal(..., document.body)`，并按视口边界夹取菜单坐标。
- **验证**（release 构建，虚拟列表 2,200 段文档）：双击段落打开 QuickEdit，卡片与目标块左缘 388px / 顶部 172px / 宽 704px 对齐，行号栏 1 行（首行号 3 对应文档行号）、13px 等宽字体/22px 行高，Esc 可关闭；此前 10,000 行文档编辑态可见 7 个高亮 token。右键图表（虚拟行 `svgParentTransformed=true`），点击点 (740, 525)，菜单挂载于 `document.body`，`position: fixed`，实测 `rect.left=740 / top=525`，与鼠标点击点完全一致；点击“编辑图表”打开 Mermaid SourceEditor，显示 5 行、首行号 8、5 个 token（1 个关键字 token）。新增 4 条 `sourceHighlight` 单测，总计 **476** 条前端测试通过；`tsc`、`pnpm build`、Tauri release 无 bundle 构建通过。
- **遗留**：不改 Winc 的单击进入编辑入口；ErgeMD 继续使用双击内容块 / 右键图表“编辑图表”。

---

## DEC-059: v0.8.0 发版前准备——清理旧跳转脚本、定版与发布元数据

- **日期**：2026-12-23
- **背景**：v0.7.3 之后已累积 Rust 文档会话、懒加载、搜索/导出优化与虚拟滚动/目录跳转修复，用户确认删除已无调用方的 `src/utils/scrollToHeading.ts`，并要求只做发版前准备，实际发版（tag、推送、构建发布）交给其它 AI 完成。
- **决策**：
  - 删除旧 `src/utils/scrollToHeading.ts`，不保留兼容层；
  - 下一版本定为 `0.8.0`（含大文档处理链路与首屏加载架构优化，按 SemVer 走次版本号），同步 `package.json` / `Cargo.toml` / `tauri.conf.json` / `Cargo.lock`；
  - 补齐中英 `CHANGELOG` `[0.8.0]` 段落并保持 `[Unreleased]` 为空（满足 release contract），README 双语下载链接与 `v0.8.0` 对齐；
  - 不创建 tag、不推送发版、不触发 CI 发布；仅完成本地清理、元数据更新与全量门禁/构建验证。
- **验证**：`pnpm test` 29 文件 / 472 passed；`pnpm test:rust` 62 passed、1 ignored；`pnpm lint` 0 errors / 47 既有 warnings；`pnpm theme:generate:check` 14 套一致；`pnpm check:agent-text` 与 `pnpm test:agent-contract` 12/12 通过（含 release contract 版本/README/Unreleased 检查）；`pnpm build`（含 tsc 与懒加载断言）通过；`pnpm exec tauri build --no-bundle --config '{"build":{"beforeBuildCommand":""}}'` 成功产出 release 可执行文件（版本 0.8.0）。未创建 tag、未推送、未触发 CI 发布。

---

## DEC-058: 浮动目录跳转改为单控制器动态目标滚动（飞行段 + 终端阻尼 + 图表延迟渲染）

- **日期**：2026-12-23
- **背景**：用户反馈点击浮动目录跳转不丝滑、末尾定位有明显瞄准卡顿。实机轨迹复现：原实现先调用 `virtualizer.scrollToIndex` 原生 smooth，再由 `jumpToHeadingWithRetry` 每 120ms 用 `behavior: "auto"` 校正、最多 12 次；虚拟列表目标 offset 依赖块测量，实测目标会随测量在 42.7k→51k 间漂移，原生 smooth 结束点偏离约 5k px，校正循环造成 39.5k→40.2k 爬行和最大 5,307px 单帧跳变。根因是同一 `scrollTop` 被原生 smooth、校正定时器与虚拟测量补偿交替写入，且目标坐标是动态变量，不可能用“先滚再事后校正”得到连续轨迹。
- **决策**：
  - 新增 [tocScrollController.ts](file:///d:/Workspace/Code/ErgeMD/src/utils/tocScrollController.ts)：由唯一 rAF 控制器独占 TOC 跳转期间的 `scrollTop` 写入，彻底移除 TOC 路径的原生 smooth 与定时 auto 校正；
  - 每帧读取实时目标：标题已渲染用精确 DOM 坐标，未渲染用虚拟列表 `getOffsetForIndex(index, "start") + 父容器偏移`；目标测量变化只改变下一帧目标速度；
  - 轨迹采用“飞行段 easeInOutSine 速度剖面（峰值约为均值 1.57×）+ 终端临界阻尼收敛（ω=24）”，速度通过加速度上限积分保证连续；精确目标/终端阶段加入制动包络 `v <= ω|e|` 与防穿越约束，消除目标 late measurement 导致的冲过头再回拉；
  - 新增 [tocJumpActivity.ts](file:///d:/Workspace/Code/ErgeMD/src/utils/tocJumpActivity.ts)：跳转期间暂停 Mermaid / PlantUML 渲染队列与 IntersectionObserver 激活，避免经过图表时渲染长任务及高度变化扰动目标；跳转结束恢复渲染；
  - 用户滚轮/触摸/按键/指针操作或新跳转可立即取消；同步修复 `FloatingTOC` 非虚拟模式高亮判断线未计 `scrollOffset`、改用相对滚动容器坐标缓存。
- **验证**（release 实测 10,161 行 / 108 mermaid 文档，目标约 47.7k px）：轨迹单调、无过冲、无反向回拉；末尾 160ms 位移 47579→47655→47675→47683→47685 平滑收敛；跳转期间 longtask 为 0，rAF 帧间隔 p50=7ms、p90=9ms、p99=15ms、max=55ms、>25ms 仅 2 帧；此前单帧最大 5,307px 跳变消失。小文档跳转同样无过冲且目录高亮正确落在点击章节。新增 4 条控制器单测，全量 472 条测试、lint、tsc/build、文档与契约门禁通过。
- **后续（2026-12-23）**：旧 `src/utils/scrollToHeading.ts` 已无调用方，用户确认后已删除；新控制器统一虚拟与普通模式跳转。

---

## DEC-057: 统一自动档位订阅与虚拟渲染阈值，修复 1 万行文档卡顿/TOC 迟滞/滚动跳回

- **日期**：2026-12-23
- **背景**：用户反馈 388KB / 10,161 行、含 108 个 mermaid 与 455 个标题的测试文档打开严重卡顿、右侧目录生成很慢、滚动不跟随。实机复现定位到三个叠加问题：
  1. `useActiveConfig` 只订阅 `configLevel`、漏订阅 `autoEffectiveLevel`：自动模式初始默认 medium（阈值 5000）与 `useAutoConfig` 判定 high（阈值 15000）并存，App 按旧阈值跳过 TOC 生成，阅读区按新阈值走 `MarkdownView` 全量渲染（3,022 blocks、14,552 DOM 节点）；
  2. 滚动时产生长任务触发自动降级 high→medium，阅读区随状态更新重渲染并切到 `VirtualMarkdownView`，整棵 DOM 换掉导致 `scrollTop` 重置为 0、TOC 此时才出现；同时 `ReadingArea` 在虚拟模式每次滚动都 `setActiveBlockIndex`，使 `VirtualMarkdownView` 每帧重渲染；
  3. `FloatingTOC` 用一次性 offsetTop 缓存计算虚拟模式高亮（虚拟滚动下标题节点反复卸载，缓存失效），且渲染期用 `scrollContainerRef.current` 判空导致 `tocItems` 先于挂载生成时目录不显示；三档 `virtualThreshold` 不同也会在自动降级时切换渲染模式。
- **决策**：
  - `useActiveConfig` 同时订阅 `configLevel` 与 `autoEffectiveLevel` 并 memo，保证 App/ReadingArea/FloatingTOC 使用同一份生效配置；
  - 三档 `virtualThreshold` 统一为 2000（与阅读区注释一致），消除自动降级时切换渲染模式的路径；`DOCUMENT_SESSION_MIN_LINES` 显式固定为 15000（与导出护栏对齐），2000–14999 行用内存内容 + 虚拟列表，≥15000 行走 Rust 分页会话；
  - 移除 `ReadingArea` / `VirtualMarkdownView` 的滚动 active block 状态回调，避免每帧重渲染；`FloatingTOC` 虚拟模式改用渲染窗口 `[data-index]` 定位当前 block 并按 `blockIndex` 二分 TOC，非虚拟模式用 `[data-toc-id]` 缓存；去掉渲染期对 `scrollContainerRef.current` 的依赖，并在高亮索引未变化时跳过 TOC 列表平滑滚动。
- **验证**：修复后 release 实机打开该文档：首帧即虚拟视图，DOM 稳定在约 565 节点（修复前 14,552），TOC 约 1.1s 就绪（修复前需滚动/降级后才出现），滚动不重置位置且目录高亮随滚动更新；稳定态 renderer 私有内存 57.2MB（修复前 221.6MB），总私有内存 376.7MB（修复前 395.7MB）。小文档实测目录首帧显示、滚动高亮正常。新增 `useActiveConfig` 2 条测试，全量 468 条测试、lint、tsc/build、文档/契约门禁全部通过。
- **取舍**：虚拟阈值统一后低档设备的虚拟化起点由 1000 提高到 2000，但低档仍保留更小的 overscan/缓存/分块；这样做换取自动降级不再中途切换渲染模式，避免滚动位置丢失和整页重挂载。

---

## DEC-056: 大文档整篇导出采用 15,000 行容量护栏（C10 收口）

- **日期**：2026-12-23
- **背景**：C10 实测（release 构建、隔离 profile、CDP 统计 DOM/节点 + 进程树私有内存采样，HTML 导出）：1MB / 28,380 行文本（22,075 blocks、DOM 峰值 50,828）峰值总私有内存 817.8MB（renderer 622.9MB，基线 343.3MB），耗时约 5.0s；5MB / 141,582 行（110,126 blocks、DOM 峰值 252,086、输出 HTML 30.3MB）峰值总私有内存 2,769.1MB（renderer 2,575.2MB），耗时 32.5s；14,999 行 / 554KB 非分页文档因原本即全量渲染 DOM，峰值 780.9MB。导出内存随文档规模近似线性增长，100MB 级全量 DOM 导出将达到数十 GB，必然 OOM/卡死。
- **决策**：采用「整篇导出容量护栏」——设置 `FULL_EXPORT_LINE_LIMIT = 15000`（与 Rust 文档会话/虚拟化阈值一致）；HTML（含章节）、PDF（含灰度）、DOCX 在进入全量 DOM 渲染或全文抓取前统一经 `guardFullExportSize()` 检查行数，超限直接 Toast 提示并中止，不提供绕过开关（避免误触导致进程崩溃）。保持 DOM 单一导出管线，不做双导出路径或流式导出。
- **验证**：100MB `large.md` 实测触发护栏耗时 6ms，renderer 私有内存 62.1→62.5MB、DOM 节点 518，未进入导出渲染；14,999 行文档低于阈值仍进入原导出流程（峰值 780.9MB）；`exportLimits` 4 条与 `exportPdf` 4 条单测通过；全量 tsc / lint / test / 契约门禁通过。
- **取舍/后续**：超过 15,000 行的文档暂不支持整篇导出（章节导出当前也走全量导出模式，一并受护栏保护）；若未来确实需要大文档导出，需单独实现按章节/分页流式导出或后台任务后再放开，不纳入本轮。

---

## DEC-055: sccache 共享编译缓存接入 ErgeMD 但默认关闭（本机间歇性 exit 5）

- **日期**：2026-12-09
- **背景**：AIVault 与 Avalon 已验证 sccache 共享缓存可跨项目复用（Avalon 全新 target 命中 303/385 = 78.7%，零 `Cache errors`）。用户要求继续处理 ErgeMD。ErgeMD 在显式预启动 server、独立端口、共享缓存与独立缓存等多种组合下仍连续出现首批 crate 全部 `exit code: 5`；server debug 日志给出 `process error: Output { status: ExitStatus(5), stdout: "", stderr: "" }`，而直接无缓存 `cargo check --lib` 52.9s 正常完成。
- **决策**：
  1. `scripts/dev.ps1` / `scripts/dev.sh` 加入共享 sccache 支持（二进制与缓存在代码目录外 `targets/_shared/`，`RUSTC_WRAPPER` / `SCCACHE_DIR` 仅进程内，退出清理，显式预启动 server），但**默认关闭**：仅 `ERGEMD_USE_SCCACHE=1` 启用，`ERGEMD_NO_SCCACHE=1` 强制跳过，另加 `ERGEMD_DEV_DRY_RUN=1` 自检。
  2. **不把 ErgeMD 计入已验证的跨项目复用范围**。已验证范围仍是 AIVault / Avalon；ErgeMD 只有在环境侧 `exit 5` 根因明确并复测通过后，才能改回默认启用。
  3. 缓存工具必须能让位：找不到 sccache 或显式 opt-in 时异常，均应降级为直接编译，不能阻断 dev。
  4. 不共用 `CARGO_TARGET_DIR`：各项目仍独立 target，避免增量污染与同名产物覆盖。
- **验证**：两脚本 PowerShell 7 AST / `bash -n`、默认与显式启用 dry-run 均通过；无缓存 `cargo check --lib` EXIT=0（52.9s）。**未验证**：ErgeMD 经 sccache 的成功编译与缓存命中；该结论如实记为失败，不声称收益。

---

## DEC-054: 第二次文本消融——J 类文字无实质增益，AGENTS.md 压到门禁指针

- **日期**：2026-12-08
- **背景**：C1-C5 已把反复犯的发版/CI/ratchet/恒真断言错误固化为自动检查。剩余 J 类判断文字是否还值得常驻上下文，需实证。
- **决策（含对冻结判据的偏离声明）**：预注册（ablation-second-pass-preregistration-2026-12-08.md）真实任务「发现并修复 progress 版本陈旧 + 补自动检查」，A（J 文字+门禁）vs B（仅门禁）各 3 复刻。盲评原始 A 中位 17 / B 15（A 高 2.0 **达到**冻结的「≥2 保留」阈值）。**但本次最终裁决偏离了冻结判据**：事后复核发现差异全在「证据诚实」维度（报告话术），实质三维（发现/修复/检查）中位完全相同（6/5/5）；归一化证据评分后 B 中位 18 反超 A 17。按用户「没明显变好一律删」的更高层指令判 J 文字出局，AGENTS.md 从 4008 B（CRLF 口径）压到 425 B（仅门禁指针 + 授权边界）。此偏离在此明示，不冒充按冻结规则执行。原始盲评分表与负向探针输出见 audit 报告（本次补入库）。
- **纠错（同日，用户指出）**：本决策曾据此删除 `docs/agents/experience/` 全部 15 个文件——**这是误判，已恢复**。理由：① 该消融用的任务（版本状态核对）根本不需要领域经验，不能证明 experience 无用；② experience/ 归 `vibe-distill` 维护，定位是**可移植的知识基料**（喂设计系统），不是「每次会话塞满上下文的提示词」——A/B 测的是后者，与它的用途错位；③ vibe-buddy README 明确 `debug-log` 归 `vibe-sync`、`experience/` 归 `vibe-distill`，两者不互相代做。正确结论：AGENTS.md 可以极简（本就不该全量引 experience），但 experience/ 必须保留为蒸馏基料，按需按域读取。
- **验证**：runAllChecks 6 组 + runReleaseChecks 4 组共 10 项自动检查、12 条 node:test 门禁测试全绿；tsc/lint 0 error/vitest 433。C1-C5 负向探针（注入重复 Unreleased、删 main 触发、写旧版本、删 progressStatus 接线）均在提交前实跑确认变红，输出见 `docs/agents/audit/second-pass-evidence-2026-12-08.md`（本次补入库）；A/B 六复刻原始评分与盲评表同见该报告。
- **取舍**：ratchet 52 处合法 stopPropagation 不再当债务；audit 报告与消融记录保留在仓库并进 FRONTMATTER_DOCS 校验；`ACTIVE_DOCS`（23 份）保留 AGENTS/DESIGN/theme 契约、核心日志、审计报告与 experience 知识基料作为链接检查目标——experience 恢复后必须继续受链接门禁保护。

## DEC-053: 把 agent-facing 文本收缩为可执行门禁

- **日期**：2026-12-08
- **背景**：审计 66 个在范围内文件共 1,131,955 B、842 个主张组，其中 R 233 / M 278 / J 331。AGENTS.md 自身 64 条中 41 条可机械执行；代码已强制 IPC ≤1000 与主题生成物一致性，但 54 处合成 `stopPropagation`、11 处组件层 `invoke`、8 处非 transform/opacity 动画与文本禁令并存。`.trae/rules/`、`docs/phase/`、CI 配置受项目规则保护，不能直接改。
- **决策**：① 新增 `scripts/check-agent-contract.mjs` 与 5 条 `node:test`，无新依赖，覆盖 pnpm 唯一、i18n 键集全等、活跃文档相对链接、核心文档 frontmatter 日期、三项 ratchet 上限；② ESLint 增加 `no-alert` 与 JSX `title`/DOM drag 属性禁令，并修复唯一一处 `alert`；③ `AGENTS.md` 从 9,463 B 压到 4,005 B，工具版本/命令表指向 manifest，机械条款指向门禁，仅保留判断与路由；④ 不修改 CI 配置，门禁以 `pnpm check:agent-text` / `pnpm test:agent-contract` 暴露，CI 接线列为待授权交接；⑤ 剩余 J 类文本先进入盲测消融，再按预注册规则删除失败项。
- **验证**：`pnpm check:agent-text` 通过；`pnpm test:agent-contract` 5/5 通过；`pnpm lint` 0 error（47 存量 warning）。`pnpm test` 与 `pnpm build` 待本阶段收口前复跑。`.trae/rules/` 与 `docs/phase/` 因项目规则冻结，未删除其死文本。
- **已知取舍**：ratchet 只拦增量，不一次性清理全部存量违规——一次性修 54 处事件传播会越过本次"文本→门禁"范围，且需独立行为回归；CI 未接线，故门禁目前依赖本地/CI 调用方主动执行。
- **存量债务收口（2026-12-08 补记）**：按用户授权清理 ratchet。① `stopPropagation` 54→52（仅修 2 处合成 onWheel 真违规，见 BUG-087；44 处合法冒泡控制保留）；② 组件层 `invoke` 11→0（新增 `useIpcActions` 薄 hook + 7 条契约测试）；③ 布局动画 8→0（ratchet 正则原把 paint 属性误当布局动画，收窄到真布局属性）。CI 新增 `push: branches:[main]` 触发门禁，`build` 加 `if` 仅 tag/dispatch 发版时跑。
- **CI 授权（2026-12-08 补记）**：用户在合并授权中明确「CI也授权给你」，`release.yml` test 作业已加 `pnpm check:agent-text` 与 `pnpm test:agent-contract` 两步；与上句「不修改 CI 配置」的旧取舍一并作废。
- **顺带修复（2026-12-08 补记）**：消融九复刻共同发现的 `Ctrl+Alt+O` 遮蔽缺陷（BUG-086）按用户「有利则做」口径直接修复并固化回归测试，详见 debug-log。
- **消融裁决（2026-12-08 补记）**：盲评 9 复刻（A 全量 ~1.24 MB / B 领域 ~50 KB / C 仅 AGENTS），中位分 A 16.0 / B 19.0 / C 17.0；预注册规则判 A 出局，已删除 `.trae/`、`docs/phase/`、`docs/superpowers/`、PDR、PRODUCT、`.codebuddy/memory`、TECH-SPEC、naming-consistency-guide、project-overview、init-report、error-log-archive、audit-2026-10-17；B 切片保留为领域文档范式。九个复刻独立发现同一真实缺陷 `Ctrl+Alt+O` 被 `Ctrl+O` 分支遮蔽，已固化为 `src/hooks/useKeyboardShortcuts.gap.test.ts`（24 用例）。进度/决策/调试三日志的历史段压缩为指针，明细走 git 历史。

---

## DEC-052: 浮层表面（`--bg-secondary` / `--bg-primary`）改为品牌色相派生，一次收口 14 套

- **日期**：2026-11-21（用户反馈快捷键弹窗底色「太灰、与主题差太远」，与上一轮夜灯代码块同源）
- **背景**：弹窗类浮层（`ShortcutsDialog` / `HoverHint` / `ImagePreview` / `LinkEditModal` / `ImageEditModal` / `SVGPreview` / `LazyMermaidBlock` / `LazyPlantUMLBlock` / `MermaidDiagram` 右键菜单 / `EasterEgg` / `ErrorBoundary`，共 15 处）统一消费 `--bg-secondary`。实测 14 套：**13 套的该值是中性灰**（C\*≤0.020、色相全卡 285°/90°），与各自品牌色相（aurora 231° 青、樱花 348° 粉、赛博 195° 青、夜灯 40° 橙）完全脱节；ThemeVault 里 11 套标着 `fallback: true`「继承 dark-base」——从未被设计过。契约文档 §11 本已规定「surface 归入推导规则（画布阶的机械派生）」，实际是手抄。
- **决策一（保持明度、只换色相与彩度）**：生成器新增派生——取源色表 `canvas.secondary` 的 OKLCH 明度，色相改用 `brand.primary`，彩度提到 `SURFACE_CHROMA_DARK=0.028` / `SURFACE_CHROMA_LIGHT=0.012`；`--bg-primary` 同步别名到该值。**monochrome 品牌色无彩度 → 保持纯灰**（尊重「纯灰度」这一主题存在理由，与 F10 同口径）。
- **为什么不提亮/压暗**：实测两条路都会撞破小字对比度——提亮使弹窗内 12px `--text-muted` 掉到 3.3–3.8；向侧栏下沉使 solarized-light 掉到 3.5、且与 `--bg-sidebar` 的 dE 只剩 1.5–2.3。只动色相不动明度，WCAG 亮度变化 ≤5%，小字对比不退化。
- **决策二（`--text-muted` 调校基准改为「画布与浮层中更不利者」）**：此前只按画布调校至 4.5，浮层底与画布不同后，夜灯 4.03 / Solarized Light 4.40 在弹窗内本就破线（既有缺陷）。改为两处都校验，不足则对浮层再调一次并取两者较小值作报告口径。
- **验证**：`theme:generate` 14 套重生成、`theme:generate:check` 一致；新增门禁 `theme-contrast.test.ts`「浮层表面上的小字 ≥4.5」（`text-muted` / `text-secondary` × `bg-secondary`，14 条），并注入回归实测能抓红（dark 改成 `#3A3530` → 1.20:1 报错）后还原；vitest **390/390**、lint 0 error（47 存量）、build 通过；无头 Edge 读真实构建 CSS 实测 9 套主题：浮层 vs 遮罩背景 1.27–3.48、`text-muted` on 浮层 4.54–4.85、WCAG 亮度较改前变化 −5.1%…+5.3%。**实机观感待用户验收**。
- **已知取舍**：亮色族晨光浮层由纯白 `#FFFFFF` 变为 `#fff8f4`（亮度 −5.1%，仍远亮于画布）；暗色族浮层带上了各自色相，同一弹窗在不同主题下颜色不同——这是刻意的主题身份，而非不一致。
- **修订（2026-11-21 同日，用户否掉品牌染色方向）**：实机后用户反馈「颜色不对，可以使用与代码块背景色看看」——品牌色相染得太满，夜灯弹窗成了明显的橙棕 `#36251f`，与代码块的中性暖灰脱节。改为**以 `canvas.code` 为基准派生**：取 code 的 OKLCH 明度 +0.03（`SURFACE_STEP`），色相/彩度完全沿用 code（不额外染色），并保证结果**高于画布至少 0.02**（`SURFACE_MIN_SEP`，浮层必须浮起而非沉下）。夜灯由 `#36251f` 改为中性暖灰 `#28241f`，aurora 族由 `#20323b`（青蓝）改为 `#33333d`（中性）。**教训**：用户说「太灰」时，直接加彩度会把主题染出用户没要的颜色；「跟随已有的中性表面（代码块）」比「自创主题色相」更符合预期。修正后 vitest 390 / `theme:generate:check` 14 一致 / build 通过。

---

## DEC-044: 交互色统一到 accent-cyan，主题色卡预览色改为运行时读 token

- **日期**：2026-11-17（来源：DESIGN.md 捕获阶段对照代码发现的三处偏差，用户要求落地修复）
- **背景**：① `theme-derived.css` 的亮色块把选区 / 选中 / 焦点边框 / 表头 / 代码标签 / 信息类 Toast 派生自 `brand-primary`，暗色块则派生自 `accent-cyan`——晨光主题下标签下划线是靛蓝、选中行与表头却是橙，同屏两套交互色；② `ReadingOptions.tsx` 手写 `themePreviewColors`，14 套主题的预览色点**全部**与生成后 token 不符（cyberpunk 仍是主题契约重构前的 `#0A0A0F` / `#BF00FF`）。
- **决策一（亮色族派生色对齐 accent-cyan）**：亮色块中 `selection-bg` / `hover-bg-subtle` / `selected-bg` / `active-border` / `table-header-*` / `code-label-bg` / `code-border` / `toast-info-*` 由 `brand-primary-rgb` 改为 `accent-cyan-rgb`，与暗色族一致。判据：D1 三层分权里「当前可操作 / 当前生效」属交互态，而 `brand-primary` 只服务品牌标识（Logo、TOC 高亮、图钉）。A/B 实渲染对比后用 B 案——A 案（现状）让同一屏出现靛蓝下划线 + 橙色选中行。
- **决策二（色卡预览改为运行时读 CSS 变量）**：新增 `src/utils/themePreview.ts`，用带 `data-theme` 的离屏节点 + `getComputedStyle` 读 `--bg-page` / `--brand-primary` / `--brand-secondary`，第四色从 `accent-pink → purple → green → yellow` 里取第一个与前三色不重复的值，结果按主题缓存；`system` 解析为当前系统明暗。删除手写表。判据：手写副本必然与生成物漂移，而主题 CSS 是既有真相源，新增主题零登记成本。
- **验证**：新增 `src/utils/themePreview.test.ts`（14 套主题 × 四色互不相同）14/14 通过；tsc 通过、eslint 0 error（47 存量 warning 不在改动文件）；vitest 329 + 14 全绿；无头 Edge 实渲染亮色 A/B 对比图与 14 套色卡网格图核对通过。**未验证**：应用内实机观感（亮色两套主题的选中/表头/代码标签会由橙转靛），待用户 `pnpm tauri dev` 确认。
- **未采用**：把 `brand-primary` 当作交互色再改组件（23 处组件已用 `accent-cyan`，改动面大且违反 D1）；把预览色写进生成器新增一份产物（多一处需要同步的构建输出）。

---

## DEC-043: 依赖缓存自主清理作业（只删永不复用的那部分）

- **日期**：2026-10-23（来源：用户在 AI-Vault 侧提出同一问题「Actions cache 现在就要做准备，每次发版要么清空、要么只保留上一次，最佳实践是什么、清了有什么影响」，定「1 和 2 一起做」：清掉本仓 tag 死重 + 两仓加清理作业。与 AI-Vault `DEC-318` 同口径）
- **事实（GitHub 文档）**：缓存**每仓库 10 GiB**、按每小时峰值计量、与 artifact 是两条独立配额；**只有撞到上限才逐出，顺序是最后访问时间最旧先删**；缓存有**分支作用域**（默认分支的才能被其他分支/PR 取到）；官方建议自己的删除跑在逐出策略之前。
- **本仓实测**：清理前 12 条 / 5002 MiB，其中 **5 条共 2194 MiB 挂在 `refs/heads/refs/tags/v0.5.0`**（Linux `v0-rust-test` 819 MiB + `v0-rust-build` 560 MiB + node 141 MiB；Windows `v0-rust-build` 535 MiB + node 140 MiB）——tag 作用域的条目下一次运行永远取不到，而 main 上同 key 各有一份活的，故删除零影响。删后 7 条 / 2808 MiB，ref 分布只剩 `refs/heads/main`。
- **决策**：`release.yml` 新增 `cleanup-caches` 作业，`needs: [test, build]` + `if: always()` + `permissions: actions: write` + `continue-on-error`；删除范围两条——① ref 非默认分支全删；② 默认分支内同一 key 只留 `createdAt` 最新一条。**取不到默认分支名即 `exit 0` 整步跳过**（否则 `select(.ref != "")` 会把全部缓存判成删除项）。
- **为什么不「每次发版全清」**：全清会让下一次三平台冷编译（AI-Vault 同轮实测 warm 下 Windows 编译 22 分钟、macOS 各 3.4 分钟），而真正的死重只占 2.1/4.9 GiB 且可精确定位；顺带 `test` 作业在 tag 上跑也会继续产生永不复用的条目，由规则①兜住。
- **验证**：两条 `gh cache list --jq` 表达式用真实数据本地跑过（本仓与 AI-Vault 现均返回空 → 作业今后是 no-op）；反证：把默认分支写成不存在的值，表达式立刻选出全部 7 条。YAML 解析通过、各 bash 段 `bash -n` 通过。**未验证**：真实 runner 上整段作业，下一次发版看 `cleanup-caches` 日志确认。
- **未采用**：`gh cache delete --all`（连主线活缓存一起删）；给 rust-cache 加 `save-if`（选项语义未核实，不为未验证的开关改 CI）；按年龄清缓存（失效判据是作用域与 key，不是年龄）。

---

## DEC-042: 发布产物附同名 zip（网盘会删可执行文件），裸包继续供更新器

- **日期**：2026-10-23（来源：用户在 AI-Vault 侧提出同一需求后要求 ErgeMD 一并做掉；zip 由 AI-Vault 侧先落地，本仓同口径移植）
- **决策一（附加而非替换）**：Release 页为每个产物额外挂一个 `<产物名>.zip`，裸包继续原样上传。判据：更新清单从 Actions artifact 里的裸包与 `.sig` 算签名，把发布物换成 zip 会让已装客户端校验失败、收不到更新；而网盘删的是 `.exe` / `.dmg` / `.AppImage` / `.deb`。两份并存解开两难。
- **决策二（逐产物成包）**：不打整批大压缩包——平台按文件校验，一个被删就全批作废，且用户只想取自己平台那颗。已是 zip 的 `*-windows-x64-portable.zip` 与 `.sig` 跳过。
- **决策三（只用系统自带工具 + 回读自证）**：Windows 用 PowerShell 内置 `Compress-Archive`/`Expand-Archive`，类 unix 用 `zip -q -j -X`/`unzip`（`-j` 保证包内成员是原文件名）。不赌 runner 装没装 7-Zip，也不用 `tar`——git-bash 自带的是 GNU tar，写不出 zip。每个包生成后立刻解压回读，成员名与字节都对得上才算成功，对不上直接 `exit 1`；本轮找不到任何产物也 `exit 1`（宁可不发，不静默少传）。
- **验证**：本机以假产物实跑 Windows 分支——4 个产物 → 4 个 zip，`.sig` 与 portable.zip 正确跳过，回读校验通过；负例（tag 与产物名不符）按预期报「本轮没找到任何可压缩的发布产物」并 exit 1；工作流 YAML 解析通过。**未验证**：类 unix 分支本机无 `zip` 命令，未实跑，由 CI 内同一套回读自证兜住。
- **连带**：`publish-updater` 未受影响（它读 artifact 的裸包与签名，zip 只进 Release）。与 AI-Vault 侧 DEC-317 同口径，两仓差异仅在发布方式（本仓 softprops 直传 Release，那边 build 直传 updates-dist）。
- **未采用**：只发 zip（更新链路当场废）；整批一个大包（按文件校验时一删全废）；用 7z 固定路径（镜像版本会漂）。

---

## DEC-041: 更新链路三改——每次启动检查、updates-dist 全量镜像、更新卡片重设计

- **日期**：2026-10-23（用户需求：updates-dist 与主仓库保持同步且额外发布一份全量产物；启动自动检测更新，无需手动点「关于」；更新提示 UI 重设计）
- **背景**：① `UpdateChecker` 启动虽有自动检查但带 24h 节流（`TWENTY_FOUR_HOURS`），用户感知为「必须手动点关于」；② updates-dist 的 `ergemd-<tag>` release 只有 updater 三件套（nsis exe / app.tar.gz / AppImage + sig），主仓库 Release 的 dmg / deb / portable.zip 无镜像；③ 更新卡片为初版样式，底部居中悬浮且展开态信息层级弱。
- **决策**：① 去掉 24h 节流，改为每次启动（挂载后 3s）检查一次，`checkUpdateEnabled` 与静默失败语义不变；`lastCheckUpdateTime` 仍写入但不再作为节流依据。② 构建期 artifact 扩展为全量产物（追加 dmg / deb / portable.zip 的 glob），`publish-updater` 组装阶段把三件额外产物按 Release 同名复制进 `RELEASE_DIR` 一并上传，updater manifest 三件套规范名不变——updates-dist 从「更新通道」升级为「全量镜像」。③ 卡片重设计：定位从底部居中改为右下角（`bottom-14 right-6`，不再需要 translateX 补偿）、420px 窄卡、展开态加图标徽章 + 版本胶囊 + 分组圆点 + 百分比进度条 + 分隔线页脚；「跳过此版本」从折叠态移入展开态页脚。全部沿用既有主题 token（`--toast-info-*` / `--accent-cyan` / `--bg-code` / `--text-*`），未新增依赖与 i18n key。
- **验证**：`tsc --noEmit` 0 错误、`pnpm lint` 0 错误（47 存量 warning）、`pnpm test` 329/329；release.yml YAML 校验通过。**UI 观感与启动检查行为待用户实机验证；updates-dist 全量镜像待下次发版实机验证**。遗留：`src-tauri/src/commands/update.rs` 的 `check_update` 命令为前端已弃用的遗留双源轮询实现（lib.rs 仍注册），暂不清理，待单独决定。

---

## DEC-040: 分发收敛为 GitHub 单一来源，下线 Gitee 产物 / Release / 更新检测

- **日期**：2026-10-23（用户决定：「产物只放到 GitHub 上，Gitee 的取消，不做双线支持了」）
- **背景**：v0.5.0 发版期间 Gitee 链路暴露三个结构性问题——① 删旧 tag 建新 tag 时 GitHub 会把原 Release 降级为 draft，导致补跑新建的 Release 缺 mac/Windows 产物，需人工从草稿捞产物补传；② Gitee 附件上传是 best-effort，境外 runner 超时即静默缺资产，国内下载链路实际不可靠；③ 更新检测双 endpoint（GitHub raw + Gitee raw）下，Gitee 清单缺资产时 updater 回退行为难以观测。产物与源码镜像的收益不对称：源码镜像（git push gitee）零成本且有价值，产物镜像成本高、故障点多。
- **决策**：① CI 删除 `sync-gitee` job 与 `publish-updater` 内的「Publish Gitee updates-dist (best-effort)」步骤，不再生成 `updates-gitee.json`、不再向 Gitee 上传附件或建发行版；`workflow_dispatch` 输入说明与 job 注释同步改为 GitHub 单一来源。② `src-tauri/tauri.conf.json` 的 `plugins.updater.endpoints` 只保留 GitHub raw 清单。③ 源码双平台托管与 tag 双推口径不变（AGENTS.md「双平台托管」不动），仅「发布流程固定」去掉「Gitee 手动建发行版」。④ GITEE_ACCESS_TOKEN secret 暂留（仓库源码仍走 Gitee 推送不需要它；后续如清理 secret 需单独决定）。
- **验证**：`python yaml.safe_load` 校验 release.yml 合法；全仓检索 gitee 仅剩 workflow 内一处说明性注释；本地 `pnpm build` 未受影响。**下一次发版（v0.5.1 或更高）实机验证：GitHub Release 五产物齐全、updater 只查 GitHub 源**（本次 v0.5.0 已按新口径人工补齐产物）

---

## DEC-039: 导出统一为 DOM 复制单管线，PDF 复用阅读视图产物（废止 DEC-023/024/026 对 PDF 的约束）

- **日期**：2026-10-21
- **背景**：导出长期分裂为两条渲染管线——HTML/章节导出走 DOM 复制 + CSSOM 序列化（管线 A），PDF 却走 `generateExportHtml.ts` 的 Markdown 二次解析渲染（管线 B）。管线 B 重新实现了 callout/表格/列表/数学/代码块渲染，与真实阅读器必然漂移，用户反馈「PDF 与屏幕上看到的不一致」。第一性原理：导出的文档应是「屏幕上所见的忠实投影」，渲染只能有一处真相；管线 A 早已是 HTML 导出路径且质量更高。MD1/DEC-023~026 当年确立「独立管线、禁 DOM query」的两个理由（虚拟滚动残缺 DOM、多 Tab 命中错误）现已被 `VirtualMarkdownView` 的 exportMode（导出时全量渲染 block）与 `domUtils.queryActiveMarkdownBody()`（取第一个可见 body、规避非活动 Tab）分别化解；但 `export.ts` 的 `extractHtmlContent` 与 `exportStyles` 两处此前仍用裸 `document.querySelector`，未接安全选择器，多 Tab（DEC-032：活动+固定+最近 3 个常驻）下存在命中错误文档的潜在 bug。
- **决策**：① 删除管线 B `generateExportHtml.ts`，PDF 改走管线 A。② 抽出唯一 seam `captureExportDocument(options)`（进入 exportMode → 等 rAF/图表渲染 → 生成自包含 HTML），HTML 文件导出、章节导出、PDF 导出全部从同一份产物派生；`exportPdf` 以 `{ forPdf: true, fontSize }` 调用。③ `generateHtmlContent`/`extractHtmlContent` 及 `exportStyles` 的 `collectAllCssVariables`/`serializeAppStylesheets` 一律改走 `queryActiveMarkdownBody()`，章节导出也限定在活动 Tab 子树内查 id，修掉多 Tab 命中隐患。④ `buildExportStyles` 补全打印分页规则（svg/表格行/数学块避免页内断裂）。⑤ Rust 打印引擎维持 `PrintToPdf` + `document.write`：前端 `@page` + `print-color-adjust:exact` 叠加 Chromium `PrintToPdf` 默认已覆盖 A4/边距/背景/无页眉页脚；显式 `PrintSettings`（需 Environment6 强转）与就绪轮询（unsafe PWSTR）增益边际且无法在本环境运行时验证，推迟到可实机生成 PDF 验证时再做（见 issue #5）。灰度 PDF 直接复用既有 `GRAYSCALE_OVERRIDES`。
- **验证**：tsc --noEmit 0 错误；vitest 全量 316/316（exportPdf.test.ts 的 mock 已从被删的 `generateExportHtml` 切到 `captureExportDocument`）。PDF 实际观感与三端（Windows 落盘 / macOS / Linux）打印效果**待用户实机生成 PDF 验证**。

---

## DEC-001: Git 推送授权口径统一为「用户显式授权后执行」

- **日期**：2026-10-17
- **背景**：旧 AGENTS.md「双平台同步」节写「推送到已配置的 remote → AI 可自行执行」，与同文件「安全边界 → Git 操作（push、commit、branch）必须先询问」直接冲突
- **决策**：统一为严格口径——commit / push / branch / 删除文件 / 完整构建均须经用户明确授权后执行
- **验证**：与本会话实际协作一致（用户每次显式指示后才执行 commit 与双平台推送）

---

## 2026-10-17 历史同步 — 自 docs/.ai/context-handover、session-snapshots、session-lessons

> 以下 DEC-002~DEC-030 为迁移前历史决策，按源文件记录日期回填；「验证」字段照实录（含「待用户验证」状态），不补写。

## 2026-10 历史同步：DEC-002 ~ DEC-030 已归档（选型以 package.json / 代码为准；被 DEC-033/039/045 取代或废止的条目不再保留正文）


## DEC-031: TOC 单一解析源（大文档跳过 extractTOC，虚拟模式 TOC 由块解析器产出）

- **日期**：2026-10-17
- **背景**：审计 M1/M2——大文档打开时 extractTOC 全文扫描 + ReadingArea 全文 parseMarkdownBlocks + chunked 初始解析三路并行；且 FloatingTOC 展示用 toc.ts 列表、跳转用 parseMarkdownBlocks 列表，两套标题检测正则有差异，存在索引错位风险
- **决策**：① 大文档（行数 ≥ virtualThreshold）App 跳过 extractTOC，store tocItems 置空；② ReadingArea 移除自有的全文 parseMarkdownBlocks，virtualTocItems 改由 VirtualMarkdownView 经 onTocReady 上行（chunked 初始解析覆盖 5000~20000 行，绝大多数文档即完整）；③ FloatingTOC 新增 items 注入属性，虚拟模式下展示与跳转共用同一份列表
- **验证**：lint 通过；待实机验证（大小文档 TOC 显示/跳转/高亮、chunked 渐进 TOC）
- **已知取舍**：toc.ts 的中文标题 fallback（「第一章 / 一、」等，仅在没有 Markdown 标题时触发）在大文档下不再生效；如遇真实场景再将 fallback 下沉为共享模块

## DEC-032: 阅读区按需常驻（活动 + 固定 + 最近 3 个 Tab）

- **日期**：2026-10-17
- **背景**：审计 M3——所有 Tab 的 ReadingArea 常驻挂载，各持解析结果与完整 DOM，内存随 Tab 数线性增长
- **决策**：常驻窗口 = 最近活动的 3 个 + 全部固定 Tab；超出者卸载阅读区，切回时经 percentageCache 恢复滚动位置
- **验证**：lint 通过；待多 Tab 大文档实测（切换流畅度、滚动恢复）
- **已知取舍**：非常驻 Tab 切回需重新解析与渲染（首次切换有成本）；固定 Tab 永远常驻，不受上限约束

## DEC-033: Mermaid 升级 12.2.0 并钉 dagre + classic

- **日期**：2026-10-17
- **背景**：mermaid 停留在 11.16.1；12.x 带来 mindmap 尺寸/居中修复（#8390/#8409）、泳道 DOM id 作用域化（#8161）、序列图解析修复、错误信息可读性等。评估确认 12.0.0 的破坏性变更（ELK 默认布局、默认主题 redux-color + neo 外观、移除 defaultRenderer）中前两项会影响本项目全部图表
- **决策**：① mermaid 11.16.1 → 12.2.0，@mermaid-js/mermaid-zenuml 0.2.3 → 1.0.1（peer 已支持 ^12，导出形态仍为 default，注册代码兼容）；② 两处 `mermaid.initialize`（阅读 + 导出）钉 `layout: "dagre"` + `look: "classic"`，冻结 12.0 的默认布局/外观变更——本项目三层主题适配与 SVG 后处理按 11.x 的 DOM 结构校准，ELK/neo 的尝鲜另行单独评估；③ 已知代价并已在变更日志声明：新引擎要求 Safari 17.4+，macOS 12 Monterey（2021）起正常，macOS 11 Big Sur（2020）及更早图表不可用（用户确认 macOS 用户量少，接受降级；minimumSystemVersion 暂维持 10.15 不变）；mermaid chunk 6MB → 8.2MB（ELK 内置且无法从标准包导入剔除，动态加载，gzip 约 2.2MB），`chunkSizeWarningLimit` 调至 8500
- **验证**：lint 0 错误、tsc 通过、vitest 24/24、vite build 通过（无 chunk 警告）；ZenUML 注册与导出形态已核查兼容
- **待办**：14 主题 × 图表类型视觉回归需用户实机确认（MarkdownSyntaxExample.md 全图表走查）；通过后再走一轮 vibe-distill 更新 experience/mermaid 的版本前提

## DEC-035: 主题色板契约重构（三层分权 + 源色表 + 图表四层 + 对比度门禁）

- **日期**：2026-10-18
- **背景**：用户提出从第一性原理审查配色体系——14 套主题手写约 60 变量漂移不可控；cyberpunk 类主题高彩度/发光长读疲劳（用户实证）；图表 fill 与文字色无绑定，实测暗色下思维导图 18 个彩色节点对比度无一达 4.5:1；导出公众号要求内联字面量。经两轮可视化对比（思维导图配色规则、正文元素分界）与用户逐屏确认（均选 A）
- **决策**：完整方案见 `docs/theme-token-contract-design.md`（待评审）。核心：① 三层分权（UI 外壳高唤醒 / 正文画布低唤醒 / 代码高亮保留 VS Code 原配）；② 标题为主题身份主战场，六级保留色相但过 ≥4.5:1 护栏；功能位（链接/行内代码/表头/引用/序号）带色过护栏，正文与分隔线近中性；③ 图表色板扩第四层 text-on-fill-N，类别色相封顶 6（仅限承载文字的并置类别）、层级用明度；④ 每主题只交源色（画布阶/墨色阶/主强调/标题色阶/代码原配），其余规则推导；⑤ 对比度门禁进 vitest（解析 CSS 源文本 + 自实现 WCAG，不新增依赖）；⑥ 第一阶段 = 契约表 + 公式 + 门禁 + light/dark 基准，完成即停
- **验证**：设计文档经独立 builder 检查（7 问，6 问已在项目约束内定断并记录于文档第 11 节）；1 项开放问题（派生色构建期生成 vs 运行时注入）待用户定夺后进入计划阶段
- **已知取舍**：门禁不覆盖 UI 外壳（D1 授权高唤醒，显式豁免清单）；主题文件可能变为生成物（取决于开放问题的答案，需为 AGENTS.md「禁整文件重写」开生成物例外）

## DEC-036: 主题契约第一阶段落地（源色表 + 生成器 + 门禁 + mindmap 接线）

- **日期**：2026-10-18
- **背景**：DEC-035 的设计经用户批准（派生色构建期生成，方案 A）后，按 `docs/superpowers/plans/2026-10-18-theme-token-contract.md` 以 subagent-driven 方式实施第一阶段（实现内联 + 每任务独立评审，因环境无通用实现型 subagent，裁定 R6）
- **决策落地**：① `scripts/theme/`：color-science（WCAG/OKLCH/text-on-fill/tuneForContrast，12 单测）+ sources（light/dark 源色表，现行值全量转录）+ generate-themes（派生全部 token，`--check` 供 CI）；② light/dark 改为 GENERATED 生成物（108/155 tokens），AGENTS.md 开生成物例外并登记 changelog；③ 三级测试门禁：源色表结构、生成物消费完整性（无兜底消费 ⊆ 定义 ∪ 豁免）+ 黄金往返、CI 对比度门禁（正文 ≥7:1，标题/图表文字 ≥4.5:1，反例守卫实证可抓红）；④ 思维导图接线：节点背景=cScale=fill + 文字=同索引 text-on-fill，连线色经 SVG 后处理按 `.section-edge-k` 覆盖为 stroke（渲染器连线实际由 cScale 上色，cScaleInv/lineColor 在 classic 外观下视觉无效——反编译实证）
- **验证**：lint 0 错误、tsc 通过、vitest 98/98、`theme:generate --check` 幂等；每任务经独立评审（Task 1/2/3/5 有修复轮，共裁定 R1-R16）
- **已知取舍/缺口**：① R12 的 divider/table-border 派生在运行时被 theme-derived.css 覆盖（12 套手写主题依赖派生层提供），阶段 3 全部主题生成后收口；② 黄金往返测试不抓源色表自身转录笔误（R15，由 Task 2 独立核对 + 实机验收兜底）；③ 12 套主题仍手写、无 text-on-fill；④ BUG-067（bg-primary 7 处无兜底消费从未定义）已修复并记入 debug-log
- **待办**：light/dark 实机验收（重点：思维导图节点文字可读性与连线鲜明度、六级标题色相、功能位配色）；通过后阶段 2（高刺激组迁移）

## DEC-037: 阶段 2 迁移方式——批量源色表转录 + 逐套门禁接入，仅修正不达标项

- **日期**：2026-10-18（高刺激组四套迁移时定断）
- **背景**：阶段 2 需迁移 cyberpunk / neon-cyberpunk / solar-flare / desert-sunset 四套手写主题。四套的共同问题是六级标题中的 H6（2.78–3.09:1）与部分标题不达 4.5:1；同时它们的 chart-fill 为「统一压暗色」（cyberpunk/desert-sunset 深紫灰、neon 压暗霓虹、solar-flare 暖棕），不承载类别信息
- **决策**：① 迁移按「源色表现行值全量转录 + 填充带实测校准（不抄 CSS 内联 oklch 注释）+ 生成器派生」批量执行，每套配 `.d.ts` 声明；② 画布/墨色/滚动条/图表中性组中继承自族 base 的部分转录为显式值，使生成物自包含；③ 标题仅在实测不达标时才由 tuneForContrast 调校（色相彩度不动、只推明度），达标的一律原样——实测结果：四套中仅 H6（及 neon 的 H3 品红）被调校，其余标题色全部逐字节保留；④ chart-fill 改为按类别色相着色（fillBand 明度/彩度入带），主题鲜明色相保留在 stroke/series 与分支连线上；⑤ 每迁一套即加入对比度门禁的已迁移列表（迁一套、验一套）
- **验证**：四套迁移后对比度门禁全绿；实测前后数据见 project-progress 阶段 2 条目
- **已知取舍**：类别着色使图表节点底色从「统一定制色」变为「类别色相淡/暗色」，这是契约的预期变化（类别用色相、层级用明度），cyberpunk 已由用户实机确认满意；若某套主题希望保留统一定制底色，需为该主题单设 fillBand 例外（当前无此类需求）

## DEC-038: 全量迁移收口（14/14）+ 功能位与灰度随契约扩展

- **日期**：2026-10-18（阶段 3 完成）
- **背景**：阶段 2 后仍有 8 套手写主题；此外设计 §5/§11.3 的 `--list-number` 功能位令牌、§11.6 的灰度导出覆盖表扩展、R14 的分隔线收口均待办
- **决策**：① 按阶段 2 同一流程批量迁移剩余 8 套（aurora / cherry-blossom / falcon / forest / monochrome / ocean / tokyo-night / solarized-light），每套一份源色表 + `.d.ts`，填充带一律按现行值实测校准（不抄 CSS 内联 oklch 注释）；② monochrome 的 `fillBand.c` 固定为 0 以守住「纯灰度」这一主题存在理由（实测生成物 fill 最大彩度 0.000）；③ solarized-light 属亮色族，填充带 L 0.957 / C 0.019——与 dark 族方向相反，同一套派生公式在明暗两模式各自成立；④ 14 套全部生成后从 `theme-derived.css` 移除 `--divider`/`--table-border` 完成 R14 收口；⑤ `--list-number` 按「色相取品牌主色 + 明度调校至 ≥4.5:1」派生（与标题同口径），并加入门禁；⑥ 灰度导出覆盖表补齐 h1/h5/h6（深色主题浅色标题在灰底会不可见）、bg-primary、table-border/border-subtle、chart 填充与文字，描边/序列与代码高亮一样保留主题色
- **验证**：门禁新断言实测抓出 solarized-light 序号色 3.59:1 不达标，改调校派生后达标——功能位色必须过护栏，不能只取原始品牌色。最终 tsc / eslint / vitest 295/295 / `--check` 十四主题一致
- **已知取舍**：`level*Bg` 字段与 `l1..l3-bg` 令牌在旧后处理规则移除后无消费者（保留作色板文档与缓存键敏感项）；`globals.css` 遗留高饱和默认块整体待清理；导出兜底路径 `renderMermaidForExport` 不带 themeVariables（既有问题，仅影响未渲染块的补救路径）

## DEC-034: mindmap 布局按设置放行（radial 默认 / dagre 层级树可选）

- **日期**：2026-10-18
- **背景**：DEC-033 全局钉 `layout: "dagre"` 冻结布局后，用户反馈 6.13 思维导图从升级前的发散放射状变成层级树。核查 12.2.0 源码：mindmap 渲染器仅在顶层 `layout` **未被用户定义**时才启用默认的 `cose-bilkent` 放射布局（`getUserDefinedConfig().layout === undefined` 判断），全局钉 dagre 使该默认失效、mindmap 落入 dagre TB 层级树
- **决策**：新增阅读设置 `ReadingSettings.mindmapLayout`（`"radial" | "tree"`，默认 `"radial"` 即升级前观感），阅读与导出两处 `mermaid.initialize` 对 mindmap 放行 `cose-bilkent`，其余图表维持 dagre 钉定不变；布局参与 MermaidDiagram 缓存键，切换即重渲染
- **验证**：tsc 通过、eslint 无错误、vitest 33/33；两种布局的实际观感与导出一致性待用户实机
- **已知取舍**：cose-bilkent 为 mermaid 动态 import 的独立 chunk（构建自动分包，Tauri 离线可用）；ELK 作第三种布局暂不提供，待需求出现再评估

## DEC-045: 侧边栏文件树改按目录懒加载；新鲜度用回焦增量刷新（不引入 watcher）

- **日期**：2026-11-19
- **背景**：侧边栏自初版起是「一次性全量快照」——`scan_workspace` 递归整棵目录后整包 IPC 回传。实测 20k 文件 401–623 ms / 3.0 MiB、50k 文件 1.31 s / 7.5 MiB，越过 AGENTS.md「单次 IPC ≤1000 条」；权限子目录因 `canonicalize` 失败被静默当空目录；外部新建/改名/删除永不可见；面板为遮罩+焦点陷阱的 modal，与已验收的 RightPanel 非模态模型相反；右键「资源管理器显示」为空函数。
- **决策**：① 后端改单层 `scan_directory`（≤1000/次，`truncated` 标记）+ 文件名搜索 `search_workspace_files`（≤200），删除全量递归；排序改自然序（数字段按数值、目录在前）。② 前端按展开懒加载，展开状态与面板宽度持久化；删除死状态 `fileTree`（根层由 FileList 自行读取，App 只做「目录仍可读」校验）。③ 新鲜度：窗口回焦 / 可见性恢复 / 面板打开 / 手动刷新 → 250 ms 防抖 → 重扫根层 + 已展开目录；**不引入 watcher**，理由是新增依赖需先评估许可证与体积、Windows 网络盘与原子保存（rename）会放大实现复杂度，而金路径「外部新增后切回来打开」已被回焦刷新覆盖。④ LeftPanel 改非模态 `region`（点外收起、无遮罩/焦点陷阱），与 RightPanel 统一。⑤ 右键接通 `reveal_in_explorer`，删除与「打开」语义重复的「在新标签页打开」。
- **验证**：5k vault 根层 0.88 ms / 7.0 KiB（改前 113–124 ms / 783 KiB），文件名搜索 6.6 ms；`tests/sidebar_scan.rs` 5 条回归（自然排序、截断、搜索、空查询、Windows 权限目录展开报错而父层可用）；vitest 366 / cargo test 全绿；`pnpm build` 通过。实机观感与交互待用户 UI 验收。
- **已知取舍**：不做 watcher → 窗口保持前台时外部改动不自动出现（点刷新或重新聚焦即可）；目录符号链接不展开（防环），文件链接可用；不做全部展开/折叠、时间排序、创建/重命名/删除/移动（阅读器定位，非文件管理器）。

## DEC-046: 悬停说明统一走 `data-hint` 浮层；滚动条闲置渐隐按 Avalon 同源实现

- **日期**：2026-11-19
- **背景**：用户指出原生 `title` 提示带系统边框、不跟主题（截图：标题栏「阅读选项」被原生框包住）；同时提出跨项目偏好——滚动条不滚动时应变淡、减小存在感（Avalon 已如此），并要求记住。
- **决策**：① 项目内禁用原生 `title`：13 处改为 `data-hint`，由全局 `HoverHint`（挂 App、Portal 到 body）渲染主题浮层（`--bg-secondary` + `--shadow-floating-card`、无边框）；悬停 320ms、聚焦即显，滚动/点击/失焦/Esc 即隐；图标按钮同时保留 `aria-label`。② 滚动条回显移植 Avalon `src/shell/scrollFx.ts`：捕获阶段监听 scroll，逐帧给滚动元素写 `--sb-alpha` / 内联 `scrollbar-color`，CSS 用 `color-mix(var(--scrollbar-thumb-hover) calc(var(--sb-alpha)*100%))` 消费；闲置 0.32、滚动 120ms 点亮、停手 450ms 后 650ms 渐隐；`prefers-reduced-motion` 直接切态；`jsdom` 缺 `cancelAnimationFrame` 时用 setTimeout 兜底，卸载时清除定时器与帧。
- **验证**：浏览器探针读 `getComputedStyle(el, "::-webkit-scrollbar-thumb").backgroundColor`，确认自定义属性确实传到伪元素（0.32 ↔ 100% 两态）；`scrollFx.test.ts` 守「滚动点亮 / 闲置回落」；tsc / eslint / vitest 367 / build 全绿。无头截图看不到滚动条，不作为判据。
- **已知取舍**：只做透明度回显，不做宽度过渡（改宽度会引发重排/滚动条闪烁）；滚动条本体悬停仍走 `--scrollbar-thumb-hover` 实色。

## DEC-047: 墨色设舒适上限（暗色 L\*84–87），并把 APCA 上限作为 advisory 检查

- **日期**：2026-11-19
- **背景**：用户反馈夜灯正文「白得刺眼」，并怀疑暗色主题共用一种白。实测（14 套 `--bg-reader`）：12 套暗色正文 L\*89.2–94.1、APCA 82.4–94.4，全部高于 Catppuccin/Nord/GitHub Dark/VS Code 的 79–81；其中 10 套正文同为 `#E0E0E0`、5 套 h1 为 `#FAFAFA`（L\*98.3）。WCAG 全部 ≥11:1，问题是对比度只有下限、没有上限。晨光正文 16.2:1 亦偏硬。
- **决策**：① 暗色正文统一到 L\*84–87（OKLCH 保色相/彩度求值）：中性组 `#D4D4D4`、夜灯 `#D9D3CE`、森林 `#C9D9C9`；`ink.heading` 与 `headingHues[0]` 封顶 L\*90（中性 `#E2E2E2`、夜灯 `#E7E1DC`）。② 晨光正文 `#171614 → #292826`（L\*16.1）、h1 `#1B1A18`；Solarized Light 正文 `#263640 → #2A3A44`（APCA 92.9→91.5）。③ 图表/思维导图的文字配对改用 `ink.heading` 而非 `ink.primary`——图内小字不是长读正文，保持较亮配对可少改填充色；仅少数 mindmap 分支色阶为维持 4.5:1 微调（色相不变，L\* 相差 ≤6）。④ `color-science.js` 新增 `apcaLc`（0.1.9 近似，±5），新增 advisory 测试 `theme-comfort.test.ts`：暗色正文 ≤88、h1 ≤95、亮色正文 ≤92，越界只 `console.warn` 不阻断。
- **验证**：14 套重生成后正文 L\*84.9–85.1（APCA 75.4–79.0）、暗色 h1 ≤87.2；`theme:generate:check` 幂等；vitest 369 全绿；无头 Edge 同屏对比（夜灯改前/改后/单色/Catppuccin/晨光）确认夜灯已接近参考主题的柔和度。**实机观感待用户验收**。
- **已知取舍**：暗色标题与正文的明度差缩小（约 5 L\*），层级更多依赖字号/字重；晨光 h1 APCA 94.9 贴近上限、Solarized Light 92.9→91.5 仍在边界；图表标签仍用较亮墨（design intent）。

## DEC-048: 性能档位改「自动为默认 + 一行手动覆盖」，视觉参数不再随档位变化

- **日期**：2026-11-19
- **背景**：Impeccable critique 给阅读选项面板 14/40；「高级 / 性能级别」被判定为过度设计——同一档位四重呈现、悬停预览会改变列表高度、双层 disclosure、12px 密排与不达标序号圆。实测三档只改变 `virtualThreshold / chunkedThreshold / initialParseLines / chunkSize / maxCacheSize / overscan`，真正需要它的只有「超大文档 + 低配设备」，而这两者运行时都能判断。
- **决策**：① 默认 `configLevel: "auto"`；旧持久值 `medium`（历史默认，几乎没人主动选）迁移为自动，显式的 low/high 保留为手动锁定。② 自动初值：`resolveAutoLevel(lines, cores, memoryGb)`——弱设备（≤4 核或 ≤4GB）→ 省内存；强设备（≥12 核且 ≥8GB）→ 流畅优先；≥3 万行且非强设备 → 省内存；其余均衡。未提供设备信息时取均衡。③ 运行时只降不升：滚动期间 4s 内出现 ≥3 次 ≥60ms 长任务则下调一档，带 600ms 滚动判定窗与 4s 滞回窗；降级在当前文档内保持，换文档重新评估。④ `composeReaderConfig(level)` 固定 `toc / interaction / virtualSizes` 为中档，只替换 `performance`——换档不再改变目录行高、虚拟块高度与动画时长（此前 high 的「更细腻动画」实为 80ms 更快，文案与事实相反）。⑤ UI：删除 `ConfigLevelSelector`（预览卡/参数表/自定义下拉），「高级」只留一行原生下拉「自动（推荐）/ 省内存 / 均衡 / 流畅优先」+ 一行「当前：{{name}}（自动）」；悬停说明走全局 `data-hint`。
- **验证**：新增 `autoConfig.test.ts`（行数统计、弱/强设备与大文档规则、降级夹紧、组合配置只换 performance）；vitest 376 全绿；tsc / eslint / build 通过。**实机观感与掉帧降级待用户验收**。
- **已知取舍**：无遥测，自动规则只能保守；WebKit 无 `longtask` 时只有自动初值、无运行时降级；手动锁定仍保留 low/high，但三档差异现在只体现在性能参数上。

## DEC-049: 外壳字号定为 11/12/13/14/16 五档，并收紧字距规则

- **日期**：2026-11-19
- **背景**：全项目字号盘点发现设计规范只定义了阅读画布阶梯与 Label 12 / App Name 14，外壳实际形成 10/11/12/13/14/15/16 七档；13px 是最大单一文本桶（30 处，含 `text-[13px]`），却无对应角色，detector 反复报 `design-system-font-size`。另有 11px 中文真文本（搜索计数、快速编辑条、关于页注释、图片预览按钮）低于 Label 12，以及 Toast 13px 与规范 Label 12 冲突。用户选定「五档阶梯 + 只修真文本」。
- **决策**：① 新阶梯：Micro 11（仅等宽/数字微元数据，中文正文类禁止）、Label 12、Compact 13（面板行/菜单/Toast/更新卡正文）、Default 14（按钮/弹窗正文/App Name）、Dialog Title 16；禁止 15px 与 rem 字号游离值。② 字距规则：正文与标题 0，`ErgeMD` 0.05em，大写分组标签 ≤0.04em（原文「App Name 唯一带字距」与实际不符，按现状修订）。③ Toast/更新卡正文归 Compact 13（此前规范写 Label 12，与用户「字太小」的反馈相反）。④ 迁移：侧栏搜索计数/相对目录、QuickEdit 工具条、About 注释、ImagePreview「重置/保存」11→12；UpdateChecker 关闭「×」15→16；ErrorBoundary 1.5rem/0.875rem → 24px/14px。语言角标等 11px 等宽微标签保留。
- **验证**：重跑字号盘点（11px 真文本清空、15px/0.6875rem 消失）；tsc / eslint / vitest 376 / build 全绿。**观感待 UI 验收**。
- **已知取舍**：13px 不做二次收缩（密集面板若升 14 会更挤）；大写分组标签保留 ≤0.04em 字距，与「例外唯一」原则改为白名单表述。

## DEC-050: 关于页定为 F 版（暗纸宋体），文案采用用户定稿

- **日期**：2026-11-19
- **背景**：critique 判定旧关于页为模板化 AI 味（18/40）；先做「版权页」改写被用户否定（"只是文档级排版"），随后用 `/prototype` 出了 A–F 六版结构原型，用户选定 F（暗纸宋体 + 72px Logo + 口号先行 + 居中入口），并给出定稿文案。
- **决策**：① 正式 `AboutPage.tsx` 按 F 实现：暗纸（`--bg-reader`）、宋体栈（Songti SC / Source Han Serif SC / SimSun 回退）、2px 圆角、72px AppIcon、24px 书名、13px 副标题、11px 等宽元数据、右上检查更新；口号 16px 先行，功能与平台两段；作者区头像 30px + 姓名 + 身份行 + 简介/三无两段；GitHub/B站/微信居中，微信二维码点击展开、Esc 先收码再关页。② 文案以用户逐字稿为准（中英同步），不自行改写主张；删除 emoji 特性 chip、发光头像、3px 左竖线卡、页脚管道符与 ⭐。③ 原型文件（A–E + 切换器）从 prototype 分支删除，仅保留在历史中；不进入 main。
- **验证**：tsc / eslint / vitest 376 / build 全绿；F 版在无头 Edge 760px 视口内不裁切、二维码展开不溢出。**实机观感待用户验收**。
- **已知取舍**：关于页采用宋体，与阅读区默认无衬线不同——这是"纸页"这一单面的刻意材质，不扩散到其他界面；EasterEgg 仍保留两个含 emoji 的 about 键。
- **修订（2026-11-19 同日）**：小字号宋体在 1× 屏上发虚，正文改为系统无衬线并统一 14px（标题 24 / 副标题与正文 14 / 元数据 12）；版式、文案与交互不变，"纸页"材质由底色与分隔线承担。

## DEC-051: 夜灯代码块底色沉到画布之下；外壳两处字号按五档阶梯上提

- **日期**：2026-11-20（用户反馈：顶栏文件名偏小；代码块语法名小且贴边；夜灯代码块底色「与主题差太远」，其它主题尚可）
- **背景**：① 标签文件名用 `text-xs`(12px)，而 DEC-049 把 12px 定为 Label 下限，文件名是标签栏主标识；② 语言标签 `text-[11px]` 属 Micro 档且贴 `top-0 left-0`（仅右下圆角），视觉上塞进角里；③ **量化取证**：14 套主题实测 `--bg-reader` 与 `--bg-code` 的 Lab 明度关系，其余 13 套代码块一律**暗于**阅读画布（如暗色族 reader L*19.3 / code L*15.5、晨光 95.6 / 92.1、森林 17.7 / 15.8），唯夜灯相反——reader `#241F1B`(L*12.2) 而 code `#2C2620`(L*15.6)，代码块浮在画布上方，正是「与主题脱节」的来源。
- **决策**：① `TabBar.tsx` 标签名 12→13px（内联 `fontSize`，避开长驻 dev 会话 Tailwind 新类不生成）；② `CodeBlock.tsx` 语言标签 11→12px、`top/left` 内缩 6/8px、6px 全圆角、1px `--border-subtle` 细边（位置/字号/内距全走内联）；③ `scripts/theme/sources/dark.js` 的 `canvas.code` `#2C2620` → `#1F1B16`，取值落在 sidebar(L*8.0) 与 reader(L*12.2) 之间并保持暖棕（非中性灰），dE 对两端各 2.7/2.3 均衡；`canvas.tertiary` 保持 `#2C2620` 不动。生成物 `dark.css` 仅 `--bg-code` 一行变化（`--bg-reader`/`--bg-tertiary` 不变）。
- **验证**：`pnpm theme:generate` 重生成 + `theme:generate:check` 14 套一致；语法高亮 7 色在新底 5.13–14.74:1、语言标签色 #F2570F 对新底 5.01:1（旧底 4.37，改善）全部 ≥4.5；lint 0 error(47 存量) / vitest 376/376 / build 通过；Playwright（暗主题，真实构建 CSS）实测：标签 12px、行高 18px、内缩 7/9px（含 1px 边框）、圆角 6px、代码底 rgb(31,27,22)、标签对比 5.01:1、与右上复制键无横向重叠。**实机观感待用户验收**。
- **已知取舍**：`--bg-code` 是共享「代码表面」令牌（短路径/更新卡/slider 轨/QuickEdit 等），夜灯下会随之变暗——与其余主题同口径，一致性收益；旧标签「角落贴边 + 底边线」改为「内缩浮动细边框」属观感调整，若用户偏好原角落样式可回退（仅 `CodeBlock.tsx` 一处）。
- **验收（2026-11-20）**：用户实机验收通过；变更日志已记入 CHANGELOG 中英两版 Unreleased（分类「优化/Changed」），按用户决定暂不发版、版本号与 tag 不动。
