---
title: ErgeMD 迁移单进程原生 Rust UI 的可行性与架构调研（基于 Winc / CPUI）
date: 2026-12-22
status: 调研完成（本阶段未修改生产代码）
scope: Winc 0.3.1030、CPUI 0.4.3、ErgeMD 0.7.3（已安装版）
---

# 结论摘要

1. **Winc 的“单进程”来自架构选择，不是配置技巧**：Winc 是纯 Rust 原生 GUI（`winit` 窗口 + CPUI 的 CPU 渲染器 `cpui-render` + `softbuffer`），没有 WebView2/Chromium、没有 JS 运行时，也没有 renderer/GPU/Network/Storage/Crashpad 子进程。UI、事件循环、渲染、编辑状态都在一个 `winc.exe` 里；并发用线程，跨线程通过 `EventLoopProxy<Envelope>` 回到主事件循环。
2. **Winc 并非永远只有 1 个进程**：它会按需启动 `winc-pty`（终端辅助进程）、LSP/DAP 进程、格式化工具进程、远端 `winc-server`，以及更新检查用的系统 `curl`/`wget`。本机实测小文件/大文件场景有瞬时的 `curl.exe` + `conhost.exe`，空闲 4 秒采样时为 1 个进程。
3. **本机实测差距（2026-12-22，Ryzen 7 9700X / 31.1GB RAM / Windows 11 26300）**：
   - Winc 空闲 1 进程，21.3 MB 私有内存 / 53.6 MB 工作集；打开 100MB Markdown 时 `winc.exe` 自身 24.0 MB 私有 / 60.0 MB 工作集，进程树合计 26.4 MB 私有 / 75.0 MB 工作集（含瞬时 curl+conhost）。
   - ErgeMD 0.7.3 任意场景固定 7 进程；空闲合计 596.5 MB 私有 / 784.1 MB 工作集；打开 100MB Markdown 合计 1087.1 MB 私有 / 1300.2 MB 工作集（渲染进程单独 908 MB 私有）。
   - 首帧对比（口径见 §2）：Winc 首次呈现 78.7–90.4 ms；ErgeMD 打开 small.md 的 FCP 为 683 ms。
4. **架构建议**：不建议立即“全量重写”。维持 Tauri 并把可落地的优化做完（例如已完成的 mermaid 懒加载，本机安装版 0.7.3 仍在首屏加载 8996 KB 的 `mermaid-UoFJrgJl.js`）；如果“单进程 + 接近 Winc 的内存/启动”是必须满足的产品约束，再启动一个受控 spike（winit + `cpui-render`/CPUI），先验证风险最高的纵向切片，再决定是否全面迁移。Winc 当前代码是 GPL-3.0-or-later，不能直接拷入 AGPL-3.0 的 ErgeMD 而不做合规评审；CPUI 是 Apache-2.0，可在保留 NOTICE/遵守商标条款前提下评估直接复用。
5. **待确认的产品问题**：单进程是硬需求，还是只是对内存/启动不满的代理指标？可接受丢失哪些功能（Mermaid/KaTeX/PlantUML/HTML-PDF-DOCX 导出/主题 CSS/无障碍/WAI）？是否接受引入 CPUI 0.4.x（pre-1.0）？这三个问题决定下一步是“继续优化 Tauri”还是“立项原生 UI 迁移”。

---

# 1. 调研范围与原材料

| 项目 | 本地路径 | 版本 | 许可证 | 说明 |
| --- | --- | --- | --- | --- |
| Winc | `D:\Workspace\Code\temp\Winc` | 0.3.1030（git `v0.2.441-2049-g63a7b59d9`） | GPL-3.0-or-later | Rust workspace：`crates/` 下 21 个 crate + `xtask`；`crates` 下 `.rs` 约 51.78 万行（含测试） |
| CPUI | `D:\Workspace\Code\temp\cpui` | 0.4.3 | Apache-2.0 | Rust 原生 CPU 渲染 UI 框架；包含 `cpui`、`cpui-render`、`cpui-icons`、`cpui-desktop`、`cpui-notify`、`cpui-test` 等 crate |
| ErgeMD | `D:\Workspace\Code\ErgeMD` | 0.7.3（已安装版） | AGPL-3.0 | Tauri v2 + React/TS + WebView2；`src` 下 20 个测试文件，i18n 269 个 key |

重要区分：

- Winc 的 `winc-app/Cargo.toml` 只依赖 `cpui-render` 与 `cpui-icons`（见 `D:\Workspace\Code\temp\Winc\Cargo.toml:35-38`），**没有使用完整 `cpui` widget 框架**；Winc 自己在 `winc-app/src/app/`、`view` 层、`winc-layout`、`winc-theme` 里实现界面组件与布局。
- CPUI 仓库同时提供完整 UI 框架（`cpui` crate：`App`/`Ui`、40+ widgets、IME/剪贴板/文件对话框/无障碍走系统接口，见 `D:\Workspace\Code\temp\cpui\README.md`）。因此“参考 Winc 自绘”与“直接用 CPUI 框架”是两条不同的迁移路线。

---

# 2. 测量方法、口径与局限

## 2.1 环境

- OS：Microsoft Windows 11 专业版 10.0.26300
- CPU：AMD Ryzen 7 9700X 8-Core
- RAM：31.10 GB
- WebView2 运行时：系统已安装（ErgeMD 使用）
- 被测版本：ErgeMD 已安装 0.7.3；Winc 已安装 0.3.1030

## 2.2 测试文档（`%TEMP%\ergemd-research`）

| 文件 | 大小 | 内容 |
| --- | --- | --- |
| `small.md` | 0.2 KB | 标题、段落、列表、代码块、表格 |
| `mermaid.md` | 0.5 KB | 5 个 Mermaid 图（flowchart/sequence/class/gantt/pie）+ 行内/块级公式 |
| `large.md` | 102400.2 KB（约 100 MB） | 重复的 Markdown 章节/段落/列表 |

`large.md` 生成方式：PowerShell `StreamWriter` 循环写入约 100 MB UTF-8 文本（脚本在证据目录同目录外临时目录，重建命令见 §8）。

## 2.3 测量口径

- **进程/内存**：`docs/research/evidence/2026-12-22/measure.ps1` 启动进程 → 等待 `MainWindowHandle != 0` 或超时 → settle 4–8 秒 → 用 `Win32_Process` 按 `ParentProcessId` 递归取进程树 → 用 `Get-Process` 取每个进程的 `PrivateMemorySize64` 与 `WorkingSet64` 求和 → 杀掉本次启动的进程树。原始 JSON 见同目录 `measure-*.json`。
- **Winc 首帧**：使用其内置测量模式（`WINC_BENCH=startup`，`xtask/src/bench.rs`、`winc-app/src/bench.rs:226` 输出 `first_present_epoch_ms`），取 `first_present - main_entry`。
- **ErgeMD 首帧**：以 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=...` 启动，读取 CDP `performance.getEntriesByType('paint')` 的 `first-paint` / `first-contentful-paint`，与 PowerShell 记录的进程启动 epoch 相加。原始值见 `docs/research/evidence/2026-12-22/startup-proxy-raw.txt`。
- **重要局限**：
  1. 每个场景只采一次；内存受 WebView2 垃圾回收时机、缓存和背景页影响，数值应看数量级而非精确到 MB。
  2. “进程树合计私有内存/工作集”是逐进程求和，可能重复计入共享页；Windows 任务管理器与 VMMap 口径会更复杂。
  3. Winc 的 `startup` 是“窗口创建到首次呈现（第 2 帧）”的程序内部时间戳；ErgeMD 是进程启动到浏览器 FCP，两者语义接近但不完全等价，只能作量级参考。
  4. ErgeMD 已安装 0.7.3 是旧构建：小文件启动时仍加载 8996 KB 的 `mermaid-UoFJrgJl.js`。本地工作区 `vite.config.ts` 已在本轮之前修好懒加载，但尚未构建发布；本报告内存数据均来自已安装的 0.7.3。
  5. 已安装版 ErgeMD 的部分场景数值不单调（idle 596.5 MB > small 407.3 MB > mermaid 271.4 MB），这是 WebView2 预加载/GC/页面状态差异，不应当作“打开文件反而省内存”的结论。

---

# 3. 基准数据

## 3.1 汇总表

| 场景 | Winc 进程数 | Winc 私有 / 工作集 (MB) | Winc 自身 `winc.exe` (MB) | ErgeMD 进程数 | ErgeMD 私有 / 工作集 (MB) | 备注 |
| --- | --- | --- | --- | --- | --- | --- |
| 空闲（无文档） | 1 | 21.3 / 53.6 | 21.3 / 53.6 | 7 | 596.5 / 784.1 | ErgeMD 渲染进程 386 / 454；GPU 132.6 / 82.1 |
| 打开 `small.md` | 3 | 23.2 / 71.7 | 20.8 / 56.7 | 7 | 407.3 / 600.8 | Winc 额外 2 个为瞬时 `curl` + `conhost`（更新检查） |
| 打开 `mermaid.md` | 3 | 23.7 / 72.2 | 21.3 / 57.2 | 7 | 271.4 / 502.5 | Winc 额外 2 个同上；ErgeMD 渲染进程 110.1 / 173.2 |
| 打开 `large.md` (≈100MB) | 3 | 26.4 / 75.0 | 24.0 / 60.0 | 7 | 1087.1 / 1300.2 | ErgeMD 渲染进程 908.0 / 965.5 |
| 首次可见内容（proxy） | 1（Winc） | — | — | 7 | — | Winc `first_present`：small 90.4 ms、mermaid 78.7 ms、large 84.6 ms；ErgeMD small FCP 683 ms（first-paint 663 ms） |

## 3.2 ErgeMD 进程角色（以 `small.md` 实测为例）

| 进程角色 | 私有 MB | 工作集 MB | 说明 |
| --- | --- | --- | --- |
| `msedgewebview2.exe` renderer | 181.1 | 249.2 | 承载 React/DOM/JS 的页面渲染进程 |
| `msedgewebview2.exe` gpu-process | 137.0 | 83.8 | GPU 合成/绘制 |
| `msedgewebview2.exe` browser | 46.5 | 139.9 | WebView2 管理/调度 |
| `ergemd.exe` | 21.5 | 56.6 | Tauri/Rust 后端 |
| `msedgewebview2.exe` utility（Network） | 11.2 | 38.4 | 网络服务 |
| `msedgewebview2.exe` utility（Storage） | 7.3 | 22.0 | 存储服务 |
| `msedgewebview2.exe` crashpad-handler | 2.7 | 10.9 | 崩溃处理 |
| **合计** | **407.3** | **600.8** | 7 进程 |

## 3.3 Winc 的瞬时子进程（实测命令线）

在 `small.md` / `mermaid.md` / `large.md` 启动后约 5 秒窗口内，进程树中出现：

```
"curl" --proxy-anyauth --globoff --ssl-revoke-best-effort --fail --silent --show-error --location --max-time 15 https://winc.si/releases/appcast-windows.xml
\??\C:\WINDOWS\system32\conhost.exe 0x4
```

两者各约 1.2 MB 私有内存，是更新检查产生的瞬时进程，不属于 UI 进程常驻部分。空闲样本（4 秒时）未捕获到它们，说明出现时间取决于启动时的更新检查线程/网络耗时。

## 3.4 资源加载旁证

ErgeMD small.md 的 CDP 资源列表显示首屏加载了 7 个 JS 资源，其中：

- `/assets/mermaid-UoFJrgJl.js` = **8996 KB**
- `/assets/katex-DVbjoPSK.js` = 512 KB
- `/assets/markdown-BEYTO5ha.js` = 575 KB
- `/assets/index-BdZ-QNLB.js` = 397 KB

这验证了此前定位的根因：已安装 0.7.3 在欢迎页/小文件场景就把 mermaid 运行时加载执行；本地工作区已通过 `vite.config.ts` 移除 mermaid 手动分块并增加 `assertMermaidStaysLazy` 构建断言（属于上一轮任务改动，不在本次调研范围）。

---

# 4. Winc / CPUI 架构证据

## 4.1 技术栈与规模

- **语言/形态**：纯 Rust，原生可执行文件；`winc` 可执行仅负责调用 `winc_app::run()`（`crates/winc/src/main.rs:1-8`）。
- **窗口**：`winit`（`winc-app/src/app/lifecycle/events.rs:147` `event_loop.create_window(attributes)`）。
- **渲染**：CPU 渲染。README 明确写明 “Windows come from winit, and rendering is done on the CPU by CPUI's renderer, `cpui-render`. On macOS, frames are written directly to an IOSurface.”（`D:\Workspace\Code\temp\Winc\README.md:150`）。`cpui-render/src/present/soft.rs:39-42,77-81` 使用 `softbuffer::Context` / `softbuffer::Surface` 绑定 winit `Window` 呈现位图。
- **CPUI 依赖**：`cpui-render` 使用 `softbuffer`、`harfrust`、`skrifa`、`zeno` 等做字形整形、字体轮廓与路径光栅化（`D:\Workspace\Code\temp\cpui\Cargo.toml:14-60`；`cpui-render/src/text/*` 与 `vector.rs`/`draw/frame.rs` 等）。CPUI README 宣称：无 GPU/无浏览器/无脚本运行时，800×600 空闲窗口 28 MB，`hello` 可执行 3 MB、macOS 约 100 ms 打开窗口，40+ widgets，系统 IME/剪贴板/文件对话框/无障碍（`D:\Workspace\Code\temp\cpui\README.md:31-44`；未经本机独立复测）。
- **Winc 规模**：workspace `crates/` 21 个 crate（`winc`, `winc-app`, `winc-backend`, `winc-config`, `winc-core`, `winc-editor`, `winc-emoji`, `winc-i18n`, `winc-keymap`, `winc-layout`, `winc-lsp`, `winc-preview`, `winc-pty`, `winc-search`, `winc-server`, `winc-syntax`, `winc-theme`, `winc-typeset`, `winc-version`, `winc-vim`, `winc-watch`）+ `xtask`。统计约 517,846 行 Rust（含测试）。

## 4.2 单进程事件循环与线程模型

| 结论 | 源码证据 |
| --- | --- |
| 事件循环基于 winit `ApplicationHandler<Envelope>`，在主线程处理生命周期、窗口事件、自定义 `Envelope` | `crates/winc-app/src/winc.rs:1356-1507` |
| 后台线程通过 `EventLoopProxy<Envelope>` 把事件投递回 UI 线程；`WindowProxy` 封装 `EventLoopProxy` | `crates/winc-app/src/winc.rs:62-90`、`winc.rs:445-489`、`crates/winc-app/src/lib.rs:333-364, 362, 374, 391` |
| 启动时创建 `EventLoop<Envelope>` 并注入主题等事件 | `crates/winc-app/src/lib.rs:333-364` |
| 字体预热、更新检查等使用 `std::thread::spawn` / `spawn_blocking`，不创建进程 | `crates/winc-app/src/lib.rs:273`（`FontPreload::new` 在线程中执行）、`crates/winc-app/src/updates.rs:172, 231, 278`、`crates/winc-app/src/app/plugins/updates.rs:583` |
| 窗口通过 winit `event_loop.create_window` 创建 | `crates/winc-app/src/app/lifecycle/events.rs:147` |

**推断**：Winc 的“单进程”不是靠 RPC 合并多个 OS 进程，而是 UI/渲染/编辑状态本来就在同一地址空间，后台工作用线程承担；线程间通信通过事件循环的 `Envelope` 排队，避免跨线程直接改 UI 状态。

## 4.3 单实例机制

- `crates/winc-app/src/instance.rs:1-10` 模块注释说明：新进程把打开目录/文件/比较文件转交给已运行 `winc`，使用 `AppLock` + 套接字（Unix）或命名管道（Windows）；`lib.rs` 的 `run()` 读取启动令牌（`crates/winc-app/src/lib.rs:72`）。
- `LaunchTokens::take()` / `forwarded()` 提供转发参数读取（`crates/winc-app/src/instance.rs:97, 113, 118`）。
- 因此用户双击第二个文件时不会启动第二个常驻 UI 进程（除非显式 `--new-instance`；本报告为了避免干扰测量，使用了 `--new-instance`）。

## 4.4 崩溃处理

- `crates/winc-app/src/crash.rs:2`：panic 信息追加写入状态目录 `crash.log`，超过大小改为 `crash.log.old`（`:17, 36`）。
- `crates/winc-app/src/crash.rs:28`：`std::panic::set_hook` 安装进程内 panic hook，不依赖 Crashpad 子进程。

## 4.5 按需子进程清单

| 子进程 | 触发条件 | 源码证据 |
| --- | --- | --- |
| `winc-pty`（终端仿真/伪终端辅助进程） | 打开/初始化终端面板时；已有则复用 | `crates/winc-app/src/app/terminal/helper.rs:130`（`start_terminal`）、`:140`（查找 helper）、`:151`（`Client::start`）；`crates/winc-pty/src/host/client.rs:72-73`（`Command::new(program)`、`CREATE_NO_WINDOW`，前后读/写线程协作） |
| LSP 语言服务器 | 打开对应语言项目并按配置启用时 | `crates/winc-lsp/src/client/writer.rs:69`（`Process::spawn(command.current_dir(&root))`） |
| DAP 调试适配器 | 启动调试时 | `crates/winc-lsp/src/dap.rs:257`（`Launch::Command(...) => Process::spawn(...)`） |
| 外部格式化工具 | 触发格式化且选择外部命令时 | `crates/winc-editor/src/tools/format.rs:957`（`std::process::Command::new(program)`） |
| `winc-server` 远端服务 | SSH 远端工作区 | `D:\Workspace\Code\temp\Winc\README.zh-CN.md:164`（“运行在远端主机上的服务进程，经 SSH 为本机执行文件操作”）；`winc-server` 为独立 crate |
| 更新检查/下载用系统 `curl`/`wget` | 启动后更新检查线程；有网络请求时 | `crates/winc-app/src/updates.rs:172/231/278`；`crates/winc-app/src/web.rs:13,22`（`Command::new(program)`）；本机实测子进程命令行见 §3.3 |

**结论**：Winc 的单进程观感应理解为“常驻 UI/渲染只有 1 个进程”；终端、LSP、调试、格式化、远端、更新检查等均按需派生外部进程。ErgeMD 的 WebView2 7 进程则是**始终存在**的固定基线，这是两者最本质的差异。

## 4.6 Winc 的性能门禁（可复用方法）

- `xtask/src/bench.rs:14,19,24,28,34` 定义预算常量：`BUDGET_STARTUP_MS=200`、`BUDGET_IDLE_MB=50`、`BUDGET_SCROLL_P95_MS=2.0`、`BUDGET_KEY_P95_MS=4.0`、`BUDGET_PREVIEW_P95_MS=3.0`。
- 测量模式通过环境变量 `WINC_BENCH` 注入（`startup` / `scroll` / `preview` / `wheel` / `find:…` / `highlight` / `idle`），被测程序输出 `WINC key=value` 再由 xtask 解析（`xtask/src/bench.rs`）。
- **注意**：`memory_once` 在非 macOS 直接返回 `None`（`xtask/src/bench.rs` 内 `if !cfg!(target_os = "macos") { return Ok(None); }`），所以其内存预算在 Windows 上并未纳入自动门禁；README 的“100 MB 内存 35 MB”是文档宣称，本机实测结果见 §3（24 MB 私有 / 60 MB 工作集，文件为 Markdown 文本而非其测试样本）。

---

# 5. ErgeMD 现状与能力对照矩阵

## 5.1 当前技术栈

- 前端：React/TS + Vite + Tailwind，依赖见 `package.json:25-79`（React 19、react-markdown、remark/rehype 系列、Mermaid 12.2.0、`@plantuml/core`、KaTeX、highlight.js、i18next、zustand、`@tanstack/react-virtual`、`markdown-docx` 等）。
- 后端：Tauri v2 + `tauri-plugin-single-instance`、`tauri-plugin-updater`、plugins fs/dialog/process/opener、SQLx/SQLite、image 等（`src-tauri/Cargo.toml:15-33`）。
- 打包与更新：`tauri.conf.json:44-111`（NSIS/MSI/deb/appimage/dmg、文件关联 `.md/.markdown`、updater endpoint）。
- 单实例与 CLI 打开文件：`src-tauri/src/lib.rs:187-203`（`tauri_plugin_single_instance` 转发给运行实例）、`lib.rs:237-278`（冷启动参数/macOS `tauri://file-open`）、前端 `src/App.tsx:471-498`。
- 能力规模：`src/` 下 20 个测试文件；i18n 269 个 key（`src/i18n/zh-CN.json`）。

## 5.2 能力对照矩阵

| 能力 | Winc/CPUI 侧实现 | ErgeMD 侧实现 | 迁移判定与风险 |
| --- | --- | --- | --- |
| Markdown 分块解析 | `winc-preview` + `winc-typeset`；`crates/winc-preview/src/markdown/mermaid.rs` | `src/utils/markdownBlocks.ts:132-240`（`parseMarkdownBlocks`）、`:950-1035`（分块解析） | **重写**；需对齐 frontmatter/数学/代码围栏/Obsidian 预处理行为 |
| Markdown 渲染与虚拟滚动 | `winc-preview` 自绘排版；Winc 自有 view/layout | `src/components/reader/MarkdownBlockView.tsx:28-82, 128-165, 235-490`；`VirtualMarkdownView.tsx:45-74, 105-149, 151-213, 241-299`；`@tanstack/react-virtual` | **重写**；虚拟列表/高度估算/lazy chunk 需重新实现 |
| Mermaid | 自研 Rust 解析/绘制：`crates/winc-preview/src/markdown/mermaid.rs`（约 47 KB）+ `mermaid/` 子目录 | `MermaidDiagram.tsx`、`LazyMermaidBlock.tsx`、mermaid 12.2.0（生产 chunk 8.8 MB） | **高风险**；Winc 实现不等于 Mermaid 全语法覆盖；需逐类图对比 |
| KaTeX 数学公式 | 未在 Winc 源码/README 中确认支持（`winc-typeset` 主要用于文本排版；是否支持 LaTeX 需后续核实，标 **未知**） | `rehype-katex` + `remark-math`（`MarkdownBlockView.tsx:28-82`）、katex chunk 512 KB | **高风险/可能需新写数学排版**，或保留 WebView/外部渲染 |
| PlantUML | 未确认支持（**未知**） | `PlantUMLDiagram.tsx`、`LazyPlantUMLBlock.tsx`、`@plantuml/core`（chunk 约 3.6 MB） | **高风险**；纯 Rust 无成熟等价物，需替换方案 |
| 代码高亮 | `winc-syntax`（自有 DFA 高亮）+ `winc-theme` | `src/components/reader/CodeBlock.tsx:37-82`（highlight.js 语言注册/缓存）、`:89-129`（视口内懒高亮） | **重写**；语言覆盖与主题 token 映射 |
| 主题 | `winc-theme`、Winc view 样式系统 | `src/styles/themes/`、`scripts/theme/generate-themes.js`、`useTheme.ts` | **重写主题 token**；CSS 主题体系无法直接复用 |
| 编辑/快速编辑 | `winc-editor`（编辑器核心）、`winc-vim`、`winc-keymap` | `src/components/reader/QuickEdit.tsx`、`src/hooks/useQuickEdit.ts`、`src/utils/quickEditLines.ts` | **重写**；选区/撤销/IME/多光标等复杂度高 |
| 文件树/侧栏/设置面板 | Winc 自绘面板（`winc-app/src/app/`、`winc-layout`） | `src/components/panels/FileList.tsx`、`LeftPanel.tsx`、`RightPanel.tsx`、`ReadingOptions.tsx`、`src/utils/fileTree.ts`；`src/stores/fileStore.ts` | **重写 UI 层**；Rust 文件扫描逻辑可保留/复用 |
| 搜索 | `winc-search`；bench 有 `find:` 模式 | `src/components/reader/SearchBar.tsx` 等 | **重写** |
| 多标签/窗口 | 多窗口由 winit + `winc-app` 管理；具体标签页实现未逐一核对 | 单窗口内多标签（`src/App.tsx:47` `MAX_RESIDENT_TABS = 3`）；Tauri 权限配置 `src-tauri/capabilities/default.json` | **重写**；需重新设计窗口/标签生命周期 |
| HTML 导出 | 未确认（**未知**；Winc README 未列为功能） | `src/utils/export.ts:122-150, 159-220, 233-259, 261-327, 337-380`（DOM 抽取、SVG 样式烘焙、异步图表等待、HTML 包装） | **重写**；当前强依赖 DOM/CSS |
| PDF 导出 | 未确认（**未知**） | `src/utils/exportPdf.ts:9-72`（调用 Rust `export_pdf`，macOS/Linux 走打印路径） | **重写**；Rust 侧打印/排版与 Winc/CPUI 无关，需自建 |
| DOCX 导出 | 未确认（**未知**） | `src/utils/exportDocx.ts:4-37`（`markdown-docx` JS 库，Tauri 写文件） | **重写或改写成 Rust 库**；风险中高 |
| i18n | `winc-i18n`（Rust） | `src/i18n/index.ts:6-44`（i18next，zh-CN/en-US，269 keys） | **重写但低风险**；可脚本迁移 key |
| 自动更新 | `updates.rs` + 系统 `curl/wget`（`web.rs:13,22`） | `tauri-plugin-updater` + `UpdateChecker` 组件 + `tauri.conf.json` endpoint | **重写**；可参考 Winc 的 `curl/wget` 思路但需签名校验方案 |
| 单实例/CLI | `instance.rs` 的 `AppLock` + 管道/套接字 | `tauri-plugin-single-instance`（`lib.rs:187-203`）+ `pending_file`（`lib.rs:171-175, 237-278`） | **可重实现**；两份逻辑可对照迁移 |
| 崩溃处理 | 进程内 panic hook + `crash.log`（`crash.rs:28`） | WebView2 Crashpad（系统托管） | 迁移后需自建 panic hook 与上报 |
| 图片/SVG 预览 | Winc 图片/预览支持未逐项核对（**未知**） | `ImagePreview.tsx`、`SVGPreview.tsx`、`sanitizeSvg.ts`、`ImageEditModal.tsx`、`LinkEditModal.tsx` | **重写 UI**；SVG 安全清洗逻辑需移植 |
| 输入法/无障碍 | CPUI 宣称走系统 IME/无障碍接口；Winc 具体覆盖需实测（**未复核**） | WebView2/DOM 语义、键盘快捷键 `useKeyboardShortcuts.ts` | **高风险**；中文 IME、屏幕阅读器、高对比度需专项验收 |

> 矩阵中标注“未知/未确认”的项不是否定 Winc，而是本次调研未在其源码中定位到对应实现；进入迁移评估前应逐项核对，不能假定“Winc 有/没有”。

---

# 6. 架构选项对比与建议

| 选项 | 内容 | 主要优势 | 主要成本/风险 | 适用条件 |
| --- | --- | --- | --- | --- |
| A. 继续 Tauri + 优化 | 保留 React/WebView2；做完懒加载、资源治理、渲染优化、打包优化 | 现有功能/测试/主题/导出全部保留；风险最低；可快速交付 | WebView2 7 进程与 ~270–600 MB 私有内存基线无法消除；单进程目标不可能达成 | 用户痛点是内存/启动而不是“必须单进程”；希望持续小步改进 |
| B. 全量原生 Rust UI 迁移（参考 Winc/CPUI） | 用 winit + `cpui-render`（或完整 CPUI 框架）重写界面；Rust 侧重写/迁移 Markdown、编辑器、预览、导出等 | 有望达到 1 个常驻进程、20–50 MB 量级内存、~100 ms 首帧；无浏览器依赖 | 工作量极大：Winc 已是 21 crate/52 万行 Rust 仍未覆盖 ErgeMD 的 KaTeX/PlantUML/DOCX/PDF/HTML 导出；主题/无障碍/IME/虚拟滚动/导出都需重做；Winc 为 GPL-3.0-or-later，不能直接复制进 AGPL 项目 | 单进程/低内存/启动速度是硬性产品指标，且有持续工程投入与法务支持 |
| C1. 混合/分阶段迁移 | 先保留 Tauri；把可独立的部分迁到 Rust（Markdown 解析、搜索、导出管线、文件扫描）；或先做原生“轻量阅读器”只覆盖基础 Markdown，复杂图表/导出仍走 WebView | 风险可控、可增量验证；能部分降低 JS 内存/启动 | 双栈长期维护成本；只要还保留 WebView，进程数就不会降到 1；“轻量阅读器”需要产品定位支持 | 希望先验证用户需求或逐步迁移 |
| C2. 仅迁移后端/领域层 | 在 Tauri 架构内用 Rust 替换 JS 侧 markdown/导出/搜索等重计算 | 不改变 UI 与进程基线，但可减少 JS 堆与主线程阻塞 | 不解决 7 进程与 WebView2 固定内存；收益有限但安全 | 作为 A 的增强项，而非独立路线 |

## 6.1 推荐

- **当前建议：选择 A（Tauri 内继续优化）+ 视需要叠加 C2**；把“是否必须单进程/能否接受功能回退”列为产品决策问题。理由：本机实测显示 ErgeMD 的主要内存占用来自 WebView2 固定多进程与页面运行时（渲染进程 181–908 MB），即使继续优化 JS 也无法达到 Winc 量级；但全量迁移的工程量（参考 52 万行 Rust 的 Winc 生态）远超一般重构，应先确认硬需求。
- **若确认目标是“单进程原生低内存”，选择 B 前先做 Gated Spike**，不要直接全量开工：
  1. 技术验证（winit + `cpui-render` 或完整 CPUI）：打开 Markdown、渲染标题/段落/列表/表格/代码块、基础搜索、中文 IME 输入、滚动大文件；测进程数、内存、首帧、滚动帧耗时。
  2. 功能差距验证：Mermaid（至少 flowchart/sequence/class/gantt/pie 五类）、KaTeX、PlantUML、HTML/PDF/DOCX 导出——逐项验证纯 Rust 方案可行性或替代方案。
  3. 工程与合规验证：CPUI 0.4.x 依赖/许可/API 稳定性；Winc GPL 代码仅作参考还是需复用（法务确认）。
  4. 预设停止条件：若高优先级功能（Mermaid 全量、KaTeX、PDF/DOCX 导出等）无法在可接受质量内原生化，则回到 A/C1，不强行迁移。
- **建议的验收阈值（需用户确认，不是现状承诺）**：若走原生迁移，可以用“空闲常驻进程 ≤ 2；打开小文档私有内存 ≤ 120 MB；打开 100MB 文本 ≤ 300 MB；首帧 ≤ 250 ms；核心文档渲染像素/内容与现有版本一致”这类可测指标作为门禁；这些数值需结合产品目标确认。

---

# 7. 许可证与合规核对

> 以下是工程侧事实整理，不构成法律意见；代码复用/合并前需法务确认。

## 7.1 三方许可证事实

| 项目 | 许可证 | 证据 |
| --- | --- | --- |
| ErgeMD | AGPL-3.0 | `D:\Workspace\Code\ErgeMD\LICENSE:2-4`；注意 `package.json` 无 `"license"` 字段、`src-tauri/Cargo.toml` 的 package 也未声明 `license`（`cargo metadata --no-deps` 中 license 为空），建议补全元数据以便 SBOM |
| Winc | GPL-3.0-or-later | `D:\Workspace\Code\temp\Winc\LICENSE:2-4`；`Cargo.toml:6-11`；`README.md:226` 说明 0.2.0 之前版本为 Apache-2.0；`NOTICE:1-28` 说明使用 `cpui-render`/`cpui-icons`（Apache-2.0） |
| CPUI | Apache-2.0 | `D:\Workspace\Code\temp\cpui\LICENSE:2-4`；`Cargo.toml:6-12`；`crates/cpui-test` 为 `Apache-2.0 AND OFL-1.1`（内置字体）；`NOTICE:2-12` 声明 `cpui-render` 源自 Winc；`TRADEMARKS.md:2-12` 说明 Apache-2.0 不授予 CPUI 名称/logo 权利，修改版/fork 需自有名称 |

## 7.2 对迁移的直接影响

- **CPUI（Apache-2.0）**：可在履行 Apache-2.0 义务（保留 LICENSE/NOTICE、标注修改）并遵守 `TRADEMARKS.md`（不使用 CPUI 名称/logo 误导官方）的前提下评估直接引入；`cpui-test` 的 OFL-1.1 字体需注意再分发条款。
- **Winc（GPL-3.0-or-later）**：直接把 Winc 代码复制进 AGPL-3.0 的 ErgeMD 属于 copyleft 组合，需法务确认兼容性、源代码提供/声明义务与混合文件标记；在获得确认前只参考架构与公开设计，不复制代码。`cpui-render` 因源自 Winc 早期 Apache-2.0 版本而以 Apache-2.0 发布（见 CPUI NOTICE），但这也意味着直接依赖 `cpui-render` 时仍需保留 CPUI NOTICE 与商标声明。
- **现有前端第三方资源**：直接依赖许可证扫描（`package.json` dependencies）显示均为宽松许可：Mermaid/KaTeX/React 等 MIT、highlight.js BSD-3-Clause、DOMPurify MPL-2.0 OR Apache-2.0、`@syenchuk/remark-abbr`/github-slugger ISC、`@tauri-apps/api` Apache-2.0 OR MIT 等。若保留/打包相关资源（字体、KaTeX CSS、Mermaid 等），需在发行物中保留相应版权与许可证声明；当前仓库未见 THIRD_PARTY_NOTICES，属于待补项（建议核实发行包）。

---

# 8. 复现步骤与证据清单

证据目录：`docs/research/evidence/2026-12-22/`

- `measure.ps1`：进程树/内存采样脚本（参数：`-Label`、`-Exe`、`-ExtraArgs`、`-SettleSeconds`）。
- `measure-*.json`：各场景原始 JSON（Winc idle/small/mermaid/large；ErgeMD idle/small/mermaid/large）。
- `paint.mjs`：ErgeMD CDP 首绘读取脚本。
- `startup-proxy-raw.txt`：Winc 首帧时间戳与 ErgeMD CDP 原始输出、换算过程、环境信息。

复现命令示例（PowerShell）：

```powershell
$dir = Join-Path $env:TEMP 'ergemd-research'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
# 生成测试文档：small.md / mermaid.md / large.md（约 100MB），内容见 §2.2 描述
# 采样（示例：ErgeMD small.md）
& .\docs\research\evidence\2026-12-22\measure.ps1 `
  -Label 'ergemd-small' -Exe "$env:LOCALAPPDATA\ErgeMD\ergemd.exe" `
  -ExtraArgs @("$dir\small.md") -SettleSeconds 6
# Winc（示例：idle）
& .\docs\research\evidence\2026-12-22\measure.ps1 `
  -Label 'winc-idle' -Exe "$env:LOCALAPPDATA\Programs\winc\winc.exe" `
  -ExtraArgs @('--new-instance') -SettleSeconds 4
# Winc 自测首帧（示例：small.md）
$env:WINC_BENCH = 'startup'
& "$env:LOCALAPPDATA\Programs\winc\winc.exe" --new-instance "$dir\small.md"
Remove-Item Env:WINC_BENCH
```

> 说明：`large.md` 未纳入仓库证据（约 100MB 二进制文本）；按 §2.2 描述可重建。Winc `--new-instance` 用于避免单实例转发；ErgeMD 启动前需确认没有残留 `ergemd.exe`（单实例会接管到已运行实例）。脚本采样结束会用 `Stop-Process` 结束本次启动的进程树；请勿对正在编辑的实例运行。

---

# 9. 待确认问题（需要用户决策）

1. **目标优先级**：单进程是硬性要求，还是内存/启动体验的代理指标？如果只是后者，是否接受“7 进程但内存降低”？
2. **功能底线**：迁移后可接受 Mermaid/KaTeX/PlantUML/HTML-PDF-DOCX 导出/主题 CSS/Obsidian 语法/图片链接编辑等哪些能力降级或延后？是否有核心用户场景必须 100% 等价？
3. **平台范围**：ErgeMD 的 Tauri 配置覆盖 Windows/macOS/Linux；原生 UI 是否三端都要支持（CPUI 支持 Windows/macOS/Linux，但字体、IME、窗口行为需逐端验收）？
4. **技术选型**：是否接受 CPUI 0.4.x（Apache-2.0，pre-1.0）作为 UI 框架/渲染层，还是只参考 Winc 架构自行选型（egui/Slint/Iced/GPUI 等）？这涉及 API 稳定性与社区支持。
5. **合规策略**：是否启动法务评审确认 Winc GPL-3.0-or-later 与 ErgeMD AGPL-3.0 的代码复用边界？在此之前是否限定“只参考、不拷贝”？
6. **工程投入**：是否有持续投入原生 UI 重写的资源与维护承诺（本报告不给日历估算，只说明工程量级：参考 Winc 21 crate / 约 52 万行 Rust 的 UI+编辑器+排版生态，ErgeMD 还需要额外补齐数学/PlantUML/导出等）？

---

# 10. 事实 / 推断 / 未知清单

- **事实（已由源码或本机命令验证）**：
  - Winc 用 winit + `cpui-render`（softbuffer）CPU 渲染，单常驻 UI 进程；后台用线程 + `EventLoopProxy<Envelope>`。
  - Winc 存在按需子进程：`winc-pty`、LSP/DAP、格式化、`winc-server`、更新检查 `curl/wget`；本机观测到 `curl+conhost` 瞬时进程。
  - Winc 单实例通过 `AppLock` + 管道/套接字转发；崩溃写 `crash.log`；有 `xtask bench` 预算与 `WINC_BENCH` 测量模式（内存预算仅 macOS 执行）。
  - 本机实测内存/进程数/首帧数据见 §3，原始输出见证据目录。
  - 三方许可证文本与本地扫描结果见 §7。
- **推断（基于源码/数据，但未做更多实验）**：
  - Winc 的 CPU 渲染 + 无 WebView 是其低内存/低启动时间的根本原因；ErgeMD 的 WebView2 7 进程是 Tauri/Chromium 架构固定成本，不能通过前端优化降到 1 进程。
  - 全量原生迁移的工程复杂度远高于普通前端重构，主要成本在 Markdown/预览/图表/数学/导出/主题/输入法等生态重建，而非窗口壳。
- **未知 / 待核实**：
  - Winc 是否支持 KaTeX/PlantUML/HTML/PDF/DOCX 导出、图片/SVG 预览的完整能力（本次未在源码中逐项定位）。
  - CPUI 完整框架在 Windows 下 Chinese IME、无障碍、多显示器、高 DPI 的实际质量（README 有宣称，未做独立测试）。
  - ErgeMD 各场景的性能是否还有除 mermaid 懒加载之外的隐藏回归（本次只测了 4 个基线场景，未做多窗口/长会话泄漏测试）。
  - 许可证兼容性最终结论需法务确认。
