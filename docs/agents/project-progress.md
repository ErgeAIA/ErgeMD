---
title: Project Progress
type: project-progress
project: ErgeMD
updated: 2026-12-23
description: >
  项目开发进度实时记录：阶段、分支、代码状态、最近进展。每次会话更新。
  AI 在本文件新增进展或修改当前状态后，必须同步更新 frontmatter 的 updated 字段为当日日期（YYYY-MM-DD）。
---

# Project Progress

> 记录当前任务状态、分支和最近进展。每次会话更新。
> 新进展插在「当前状态」之后、旧「最后更新」之前。

---

## 当前状态

- **2026-12-23 · 修复 critique F1–F6：编辑真实落盘与编辑/对话框样式收口（DEC-062）**：代码块编辑改为替换围栏源码并真实写盘（不再假成功 Toast）；链接/图片编辑改为替换 Markdown 源码写盘并刷新 DOM（失败保留弹窗/编辑态并提示），新增 `blockEditSave.ts` / `markdownSourceEdit.ts` 与 4 条源码替换单测。删除 `globals.css` 覆盖 Tailwind v4 的未分层 `*` 重置，新增 token 化 `.editor-*` / `.edit-dialog-*`；QuickEdit 与图表编辑工具栏统一 44px、按钮 36px、文字 ≥12px、脏态琥珀加粗圆点、窄窗折叠提示；Link/Image 模态统一主题化 Portal 对话框（输入 38px、关闭 32px、无渐变发光、`div` 标题）；Mermaid/PlantUML 编辑预览限宽独立横向滚动并隐藏编辑态 HoverHint，阅读态悬停提示保留。复审补丁：修正脏态/编辑徽标在 14 套主题的对比度（最低 5.00 / 4.81），补齐 SourceEditor 焦点环、Mermaid/PlantUML 工具栏防压缩、代码围栏 CRLF 保持、CodeBlock 的 `pre > div > pre` 非法嵌套消除与弹窗异步保存兜底。release 实机（900×640）验证 F1–F6 全通过；tsc / lint 0 error / vitest 481 / build / Tauri release 通过，v0.8.0 仍未打 tag/推送。
- **2026-12-23 · 阅读态可选行号 + 分隔线恢复平滑渐变（DEC-061）**：修复 Markdown 分隔线退化为三段色块（根因：2px 高透镜 SVG 路径光栅化覆盖率量化；改为 `hr` + CSS 线性渐变 `accent-cyan → accent-purple`，普通与导出统一）。设置新增“显示行号”（`readingSettings.showLineNumbers`，默认关闭），开启后普通与虚拟阅读模式在非空块左侧按 `block.startLine + 1` 显示真实源码行号并跳过空行，编辑态行号常显、导出不输出；旧配置自动补默认值；设置中的“固定目录”“显示行号”已由勾选框改为点击切换的滑动开关（`role="switch"`）。release 实测：分隔线采样颜色平滑过渡；普通模式行号 `1/3/5/7`，虚拟模式首屏 20 个行号正确跳过空白与图表源码行。tsc/build/release 构建通过，前端测试仍 476 条，门禁待最终复核后提交。v0.8.0 仍未打 tag/推送。
- **2026-12-23 · 轻量编辑态升级为原位源码编辑器，修复图表右键菜单位置（DEC-060）**：按 Winc live preview 的“统一源码 + 原位展开”思路，新增 [SourceEditor.tsx](file:///d:/Workspace/Code/ErgeMD/src/components/reader/SourceEditor.tsx) 统一 Markdown / 代码块 / Mermaid / PlantUML 编辑态：透明 textarea + 高亮层 + 真实文档行号栏、当前行行号高亮、横向滚动同步、Tab 缩进、Ctrl+Enter/Esc；新增 [sourceHighlight.ts](file:///d:/Workspace/Code/ErgeMD/src/utils/sourceHighlight.ts) 为 Mermaid/PlantUML 提供轻量着色（复用现有 highlight.js，不新增依赖）。QuickEdit 由固定裸 textarea 改为与块对齐的编辑器卡片；图表编辑态改为顶部工具栏 + 编辑器 + 实时预览。右键图表菜单与 SVG 预览 portal 到 `document.body`，按视口坐标夹取边界，解决虚拟行 `transform` 导致 fixed 菜单跑到右下角。虚拟列表实机验证：菜单点击点 (740,525) 与菜单实际 left/top 完全一致；SourceEditor 行号/字体/高亮/Esc 均正常；新增 4 条高亮单测，全量 476 条测试通过，tsc/build/release 无 bundle 构建通过。v0.8.0 仍未打 tag/推送，待本轮提交后由其它 AI 完成发版。
- **2026-12-23 · v0.8.0 发版前准备完成（DEC-059，待其它 AI 执行发版）**：删除已无调用方的旧 `src/utils/scrollToHeading.ts`；版本定为 `0.8.0`，同步 `package.json` / `src-tauri/Cargo.toml` / `src-tauri/tauri.conf.json` / `Cargo.lock`；补齐中英 `CHANGELOG` `[0.8.0] - 2026-12-23`（覆盖 Rust 文档会话、首屏/图表/公式/高亮按需加载、搜索优化、导出护栏、虚拟渲染与目录丝滑跳转修复），`[Unreleased]` 保持为空；README 双语下载链接更新到 `v0.8.0`。验证全绿：vitest 472、cargo test 62（1 ignored）、lint 0 errors、theme 14 套一致、契约 12/12、`pnpm build` 与 Tauri release 无 bundle 构建成功。**本次只做准备，未打 tag、未推送、未触发 CI 发布**；发版由用户安排的其它 AI 接手（提交/推送 main、打 `v0.8.0` tag + 双推/CI、核对 Release 与 updates-dist 产物）。
- **2026-12-23 · 浮动目录跳转改为单控制器丝滑滚动（DEC-058）**：根因为虚拟列表 `scrollToIndex` 原生 smooth + `jumpToHeadingWithRetry` 每 120ms `auto` 校正互相打断，且目标 offset 随测量漂移（实测 42.7k→51k，最大单帧跳变 5,307px）。已实现唯一 rAF 控制器：实时目标（DOM 精确优先，否则虚拟 `getOffsetForIndex`）、easeInOutSine 飞行段 + 临界阻尼终端、加速度上限 + 制动包络防超调；跳转期间延迟 Mermaid/PlantUML 渲染避免长任务和高度扰动；移除 TOC 定时校正。release 实测 10,161 行文档：轨迹单调无过冲、末尾 160ms 平滑收敛到目标、longtask 0、rAF p50/p90/p99=7/9/15ms（max 55ms，>25ms 仅 2 帧）；小文档高亮修正为先按容器坐标再计 `scrollOffset`。新增 4 条控制器单测，全量 472 条测试与全部门禁通过。旧 `src/utils/scrollToHeading.ts` 已无调用方，按删除确认红线暂保留。
- **2026-12-23 · 修复 1 万行文档打开卡顿、TOC 迟滞与滚动跳回（DEC-057）**：用户 388KB / 10,161 行（108 mermaid、455 标题）测试文档复现：`useActiveConfig` 漏订阅 `autoEffectiveLevel` 导致 App 与 ReadingArea 档位错位、TOC 不生成且阅读区全量渲染 3,022 blocks / 14,552 DOM；滚动长任务触发自动降级后切换虚拟视图并把 `scrollTop` 重置为 0；同时虚拟模式每帧滚动回调触发 ReadingArea/VirtualMarkdownView 重渲染、FloatingTOC 高亮缓存失效且首帧被 ref 判空挡住。已修复配置订阅、三档统一虚拟阈值 2000（Rust 会话阈值显式保持 15000）、移除滚动状态重渲染、FloatingTOC 虚拟高亮按 `[data-index]` 定位与首帧显示。实机复测：首帧虚拟视图，DOM ~565，TOC ~1.1s 就绪，滚动位置不再跳回且高亮跟随；renderer 私有内存 221.6→57.2MB、总私有内存 395.7→376.7MB。新增 `useActiveConfig` 2 条测试，全量 468 条测试与全部门禁通过。
- **2026-12-23 · 大文档导出内存实测与 C10 容量护栏收口（DEC-056）**：实测 HTML 全量导出：1MB / 2.8 万行峰值 817.8MB（耗时 5.0s）、5MB / 14 万行峰值 **2,769.1MB**（renderer 2,575.2MB、耗时 32.5s、输出 HTML 30.3MB）、14,999 行 554KB 峰值 780.9MB；随规模线性增长，100MB 级全量 DOM 导出必然 OOM。已落实统一护栏 `FULL_EXPORT_LINE_LIMIT = 15000`：HTML/PDF（含灰度）/DOCX 导出前检查当前文档行数（优先用 Rust 会话 `lineCount`），超限 Toast 提示并中止，不进入全量渲染/全文抓取；100MB `large.md` 触发护栏耗时 6ms、renderer 仅 62.1→62.5MB、DOM 518 节点。验证：`exportLimits` 4 条 + `exportPdf` 4 条单测、全量 tsc/lint/test/契约通过。**未验证**：允许阈值以下的非分页导出完整写盘（原生保存对话框需人工确认；实测已进入导出渲染且内存峰值 780.9MB）。
- **2026-12-09 · sccache 接入评估收口：默认关闭，显式 opt-in（DEC-055 / BUG-088）**：`scripts/dev.ps1` 与 `scripts/dev.sh` 已加入共享 sccache 的注入、预启动与环境变量清理逻辑，但**默认不启用**——本机 ErgeMD 目录上连续复现 `rustc` 子进程 `ExitStatus(5)`（stdout/stderr 全空），同一 server 在已有 target 上可编译、在全新 target 上必败，不能把缓存工具变成构建单点故障。仅设置 `ERGEMD_USE_SCCACHE=1` 时启用，`ERGEMD_NO_SCCACHE=1` 始终可强制跳过；另加 `ERGEMD_DEV_DRY_RUN=1` 供自检。**验证**：PowerShell 7 AST + 两个脚本 dry-run（默认关闭 / 显式启用）通过；无缓存 `cargo check --lib` EXIT=0（52.9s）；**ErgeMD 共享缓存复用未证明，未默认启用**。
- **2026-12-09 · 跨项目端口清单落地**：在代码目录 `targets/PORTS.md` 建立 6 个 Tauri 项目 + sccache 共享服务的端口登记表，明确 `1420` 三项目冲突、`1421` 与 host 模式 HMR 冲突的现状，并写入新项目端口登记规则；未改任何项目现有端口。
- **当前分支**：main（v0.8.0 已完成发版准备，待打 tag 发布；历史分支 `docs/agent-text-audit` 已合并删除）
- **阶段**：v0.8.0 已完成发版准备（2026-12-23 定版，待打 tag 发布；线上仍为 v0.7.3）
- **代码**：已有完整可运行代码（Tauri 2 + React 19，v0.8.0 发版准备版）
- **工具链**：pnpm@11.16.0 / Node 22（CI）/ Rust stable（CI）/ vitest 3.2.7
- 2026-12-08 合并前 review 收口（4 项 P2）：DEC-054 明示「本次裁决偏离冻结的 ≥2 判据」及理由；盲评分表/6 复刻映射/C1-C5 负向探针输出入库 `docs/agents/audit/second-pass-evidence-2026-12-08.md`；恢复 audit 文档的 frontmatter 校验；C5 扫描范围扩到 `scripts/*.test.mjs` 并加 `assert.ok(true)` 恒真检测（注入探针确认变红）。门禁仍全绿。
- 2026-12-08 第二次规则审计收口（DEC-054）：① C1-C5 自动检查落地（发版契约/CI 触发/progress 状态/ratchet 上下限/恒真断言），负向探针全部确认有效；② 预注册 A/B 消融（真实任务：发现并修复 progress 版本陈旧）A 中位 17 vs B 15，归一化证据维度后 B 18 反超 A 17，实质三维无差异——J 类文字判负；③ AGENTS.md 4008→425 B 仅留门禁指针；曾误删 `docs/agents/experience/` 15 文件，经用户指出后已恢复——experience 是 vibe-distill 的可移植知识基料（喂设计系统），不是常驻上下文，A/B 用版本核对任务测它是错配。门禁全绿：check:agent-text / contract 12/12 / tsc / lint 0 error / vitest 433。
- 2026-12-08 发版 v0.7.3（commit `83672d6`，tag `v0.7.3` 已双推）：仅一个用户可见修复——图片/SVG 预览滚轮缩放不再带动正文滚动（合成事件改原生监听，BUG-087）。CHANGELOG 中英 `[0.7.3]` 已记录且 `[Unreleased]` 保持为空（这次未重复上版失误）。门禁全绿：check:agent-text / contract 6/6 / tsc / lint 0 error / vitest 433 / theme 14 套 / build。CI 两 run：main push 48004863595（Lint & Test success、Build skipped，触发器第 2 次验证）、tag 48004877504（7 作业全 success）。GitHub Release 9 产物齐全；updates-dist manifest 0.7.3 三平台签名齐全、下载 URL 实测 200。实机观感待用户验收。
- 2026-12-08 CI 触发器 + 存量债务收口：① `release.yml` 加 `push: branches:[main]`，`build`/`publish-updater` 加 `if` 仅 tag/dispatch 跑；实跑 run 48001224990 证实 Lint & Test success、Build/Publish skipped。② 按真实语义清 ratchet：stopPropagation 54→52（仅 2 处合成 onWheel 真违规改原生 + ESLint selector 硬拦；44 处合法冒泡控制保留，见 BUG-087）、组件层 invoke 11→0（新增 `useIpcActions` 6 命令薄 hook + 7 条契约测试）、布局动画 8→0（正则误把 paint 当 layout，收窄到真布局属性）。门禁：check:agent-text / test:agent-contract 6/6 / tsc / lint 0 error / vitest 433 全绿。③ CHANGELOG `[Unreleased]` 已清空、`[0.7.2]` 归位（修发版漏清重复条目）。
- 2026-12-08 发版 v0.7.2（tag `v0.7.2` 已双推，CI 发版中）：① 修复 `Ctrl+Alt+O` 被打开文件分支遮蔽（BUG-086，消融九复刻共同发现）；② 图片预览保存本地图片由 `alert` 改为 toast 提示（review P1 收口）；③ 滚轮手势/F11 补 5 条行为回归（F11 全屏、Ctrl+滚轮字号 12–32 步进与下限、Shift+滚轮行高 1.0–3.0 步进、Ctrl+Shift 不冲突），`gap.test.ts` 共 28 用例；④ CHANGELOG 中英 Unreleased 条目归档至 [0.7.2] 并补记（审计合并时曾漏记用户可见修复）；⑤ README 双语下载链接更新 v0.7.2。门禁：check:agent-text / test:agent-contract 6/6 / vitest 418 / lint 0 error / theme:generate:check 14 套 / build 全绿。CI run 47991273698 全绿（7 作业：Purge / Lint & Test【含新接入的两条 agent-text 门禁首次实跑通过】/ 三平台 build / Publish updater manifest / cleanup-caches）；GitHub Release「ErgeMD v0.7.2」9 产物齐全（portable.zip / setup.exe+zip / dmg+zip / AppImage+zip / deb+zip）；updates-dist release ergemd-v0.7.2 9 资产，manifest version 0.7.2 三平台签名齐全，updater 三件套下载 URL 实测 200
- 2026-12-08 Agent-facing 文本审计阶段 1（只读清单已完成）：在分支 `docs/agent-text-audit` 建立基线；66 个在范围内文件共 1,131,955 B。842 个主张组分类为 R 233 / M 278 / J 331。新增 `docs/agents/audit/agent-text-audit-2026-12-08.md`，逐文件字节表、主张级分类、16 条高风险陈旧口径、5 处机械缺陷已落盘。已核实 `MAX_DIR_ENTRIES=1000` 在代码中强制；同时确认 54 处合成事件 `stopPropagation`、16 处组件层 `invoke` 与文档禁令冲突。`.trae/rules/` 与 `docs/phase/` 因项目规则禁止修改，未做删除；CI 配置同样禁止修改，门禁将以本地脚本/测试交付。下一阶段：把可机械执行条款落成无新依赖的脚本与测试，再删除允许范围内的死文本
- 2026-12-08 Agent-facing 文本审计阶段 2+3（门禁落地 + 盲测消融完成）：新增 `scripts/check-agent-contract.mjs`（pnpm 唯一 / i18n 键集全等 / 活跃文档死链 / frontmatter 日期 / 三项 ratchet / CSS 注释卫生共 6 项检查）与 6 条 `node:test`；ESLint 加 `no-alert` 与 JSX `title`/DOM drag 禁令并修复唯一 alert（`ImagePreview.tsx`）；`AGENTS.md` 9,463→约 3.9 KB。修复 `mermaid-mindmap.css` 注释自引「星+斜杠」序列导致的 CSS 解析吞声明（BUG-077 同型复发）。盲测：A/B/C 三条件 ×3 复刻，盲评中位 16.0/19.0/17.0，按预注册规则删除 A 集（约 1.2 MB 历史规则/规格/技能文档），B 切片（AGENTS+DESIGN+领域经验）保留。九复刻独立发现 `Ctrl+Alt+O` 快捷键缺陷，已固化回归测试。门禁全绿：check:agent-text / test:agent-contract / lint 0 error / vitest 414+ / theme:generate:check / build。**未验证项**：实机观感无涉；CI 接线需授权。
## 已知未决事项

> 2026-11-21 之前的按日流水已归档；明细见 git log 与 CHANGELOG。以下事项迁移自历史交接文档，均待处理。

| # | 事项 | 来源 | 状态 |
| --- | --- | --- | --- |
| 1 | PDF 导出 SVG 链接问题：带图片链接的文档导出 PDF 出现大量横线，疑与导出失败日志 `localhost-*.txt` 有关 | 20260601-01 交接 §10 | 待调查；PDF 导出后经 v0.4.x 迭代，需先复现确认是否仍存在 |
| 2 | Event Modeling 图表暂不支持（Mermaid runtime capability，报 UnknownDiagramError） | Phase 16A 调研（20260509-02 交接） | 暂缓，未排期 |
| 3 | Mermaid v11 中文/CJK 字符宽度计算错误，每节点缺最后一个字符 | BUG-015 | 上游 Bug，等官方修复；勿降级 v10（esbuild 不兼容） |
| 4 | portable zip 命名不一致：README 写 `ErgeMD-v{x}-portable.zip`，实际 asset 为 `ErgeMD-v{x}-windows-x64-portable.zip` | BUG-052 | 遗留未修，下次改 README 时顺手统一 |
| 5 | macOS x64 跨编译缺失：CI 矩阵只跑 macos-arm64，Intel Mac 无原生包 | BUG-051 / DEC-029 | 临时方案（README 已标注 arm64-only），待补跨编译工具链 |

## 历史阶段脉络（2026-04 ~ 2026-06，同步自 docs/.ai/context-handover）

| 时间 | 阶段 | 内容 |
| ---- | ---- | ---- |
| 2026-04-30 | 收尾 Bug 修复 | details 折叠失效、Tab 右键无效；确定基于块虚拟化（≥500 行）、Mermaid 锁定 11.14.0、HTML 块解析标签栈 |
| 2026-05-08 前 | Phase 1-6 | 项目结构 / Markdown 渲染 / 主题系统 / 虚拟滚动 + TOC / 14 主题 CSS 变量架构 / 导出 + 国际化 + 右键菜单，全部通过 |
| 2026-05-08 | Phase 6 优化 | AGENTS.md 建立并整合 CLAUDE.md（当时决策，2026-10-17 才真正落地）；14 主题 Mermaid 完整变量体系同步完成 |
| 2026-05-09 | Phase 13.7 / 15 / 16A / 17 / 18 | Mermaid 变量架构清理（移除 328 个重复变量）；Packet/Radar/Treemap 修复；ZenUML/Event Modeling 调研判定暂不支持；Markdown 列表与强调文字主题适配；TOC 点击定位修复 |
| 2026-05-10 | Phase 18-R3 | Wardley 背景根因修复、Ishikawa 轻量适配、Mermaid 适配原则确立 |
| 2026-05-19 | 生产构建修复 | Tauri 2 production build 图片无法加载（CSP + asset 协议 scope 双根因，DEC-028） |
| 2026-05-22 | Windows 文件关联 | 冷启动 file-open 不触发 + 最近文件竞态（dbReady）修复 |
| 2026-06-01 | Phase 19 | PDF 导出重构为独立管线；PlantUML 导出渲染；多文档/内联解析/Callout 修复（待用户实机验证） |
| 2026-06-10 | ZenUML + CI | fragment-border 遮挡消息线修复；tauri-action@v0 不跑 build，改用 pnpm tauri build |
| 2026-06-13 前 | 发布修边 | macOS dmg / app.tar.gz 链接 404 修复（rename-bundle.js 补 tar 打包） |
| 2026-06-14 后 | v0.4.1 → v0.4.4 | 版本迭代至 0.4.4（含 createUpdaterArtifacts 自动更新签名链路，私钥约定见 AGENTS.md） |
| 2026-10-17 | 协作契约初始化 | vibe-init 状态 D 受控迁移；docs/.ai 历史过程文档同步入 docs/agents |
