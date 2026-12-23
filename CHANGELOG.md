# 更新日志

本项目的所有重要变更都会记录在此文件中。

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)。

## [Unreleased]

## [0.8.0] - 2026-12-23

### 优化

- **大文档打开、滚动、搜索与编辑全面提速**：新增 Rust 文档会话（`DocumentStore`），全文读取、行索引、分页读取、范围替换、搜索与字数统计下沉 Rust；大文档按页解析渲染，QuickEdit 保存不再整篇穿越 IPC；非驻留标签释放会话、切回时按需重开；`read_file` 改为后台阻塞读取并一次返回行数与 mtime
- **首屏只加载需要的能力**：阅读区、Markdown 渲染栈、KaTeX 公式、代码高亮、Mermaid / PlantUML 图表改为按需分块加载，启动不再解析重型运行时；构建期加入懒加载断言防止回退
- **搜索更快、更省**：首页命中与总数一次返回，其余命中滚动时按需加载；Rust 侧加速 ASCII 大小写不敏感扫描，大文档搜索防抖收紧；连续深行跳转会取消 / 合并过期请求
- **大量标题不再拖慢阅读区**：浮动目录改为虚拟列表，只渲染可见条目；一万行文档首帧直接进入虚拟视图，自动档位统一订阅，目录约 1.1 秒就绪，滚动期间不再触发整页重渲染
- **导出更省内存并加入容量护栏**：导出模式跳过普通块的 `data-raw` 编码副本；HTML / PDF（含灰度）/ DOCX 整篇导出限制为 15,000 行以内，超限时提示并中止，避免大文档导出导致内存暴涨或崩溃
- **轻量编辑改为原位源码编辑器**：Markdown 内容块、代码块、Mermaid / PlantUML 图表编辑态统一使用带真实文档行号、语法高亮（含 Mermaid / PlantUML 专用着色）、当前行提示与横向滚动的等宽源码编辑器，替代原先的裸文本框与固定浮层样式
- **阅读态可选显示行号**：设置中新增“显示行号”滑动开关（默认关闭），与“固定目录”统一为点击切换的开关样式；开启后在普通与虚拟阅读模式的块左侧按块起始行显示源码行号，跳过空行；编辑态行号保持常显，导出模式不输出行号
- **共享编译缓存改为显式启用**：sccache 默认关闭，仅设置 `ERGEMD_USE_SCCACHE=1` 时启用，避免本机偶发编译失败影响开发

### 修复

- **点击浮动目录丝滑跳转到目标章节**：改用唯一滚动控制器，每帧读取实时目标并采用连续减速轨迹与无超调收敛；跳转期间暂缓 Mermaid / PlantUML 渲染，消除末尾卡顿、来回瞄准与硬跳；小文档目录高亮不再慢一拍
- **一万行文档打开卡顿、目录生成慢、滚动跳回**：修复自动档位与阅读区配置不同步、滚动触发切换渲染模式导致滚动位置归零的问题；虚拟模式移除每帧状态更新，目录按渲染块定位高亮并首帧显示
- **虚拟列表下图表右键菜单错位**：Mermaid / PlantUML 的“编辑图表”菜单与 SVG 预览改为 portal 到顶层并按视口坐标定位，虚拟行的 `transform` 不再把 `position: fixed` 菜单带到右下方
- **Markdown 分隔线恢复平滑渐变**：原先 2px 高度的 SVG 透镜路径在光栅化时被压成三段色块；现统一改为 CSS 线性渐变（强调青 → 强调紫），主题切换与导出均保持连续渐变
- **代码块、链接与图片编辑会真实保存**：代码块编辑不再弹假成功提示，链接与图片编辑不再只改当前会话内存；三者都会替换 Markdown 源码写回文件并刷新渲染，保存失败时保留编辑态/弹窗并给出提示
- **修复全局重置样式吞掉内边距与编辑态偏小**：移除覆盖 Tailwind utilities 的全域 `*` 重置，工具栏、按钮、输入框与 Toast 的内边距恢复；编辑工具栏提升至 44px、操作按钮 36px，编辑与对话框文字不再低于 12px，未保存状态用琥珀色加粗圆点区分，窄窗自动折叠快捷键提示
- **链接/图片编辑弹窗统一为主题化对话框**：改为 Portal 挂载到顶层，去掉青色渐变发光按钮与标题样式污染，输入框 38px、关闭按钮 32px、保存/取消按钮 36px，与全站弹窗保持一致
- **图表编辑态预览不再横向溢出或遮挡**：Mermaid / PlantUML 编辑工具栏与全站编辑态统一，预览限宽并在卡片内独立横向滚动，编辑态隐藏“点击图表放大查看”悬停提示

## [0.7.3] - 2026-12-08

### 修复

- **图片/SVG 预览滚轮缩放不再带动正文滚动**：此前预览里滚轮缩放用 React 合成事件拦截，挡不住原生滚动监听，缩放时正文会跟着滚；现改为原生监听并彻底阻断传播

## [0.7.2] - 2026-12-08

### 优化

- **弹窗与悬停提示的底色跟随主题**：快捷键弹窗、悬停说明、图片预览工具栏等浮层不再是与正文同色的中性灰，改为以代码块底色为基准、比正文画布略亮一档

### 修复

- **夜灯与 Solarized 浅色主题弹窗内的小字更清晰**：说明性小字在浮层底色上的对比度提升到 4.5:1 以上
- **`Ctrl+Alt+O` 现在真的打开文件夹**：此前该快捷键被「打开文件」分支抢先命中、键盘上无法打开文件夹，现按下后直接弹出选择文件夹对话框
- **图片预览右键「保存」在暂不支持的场景给出提示**：保存本地图片时不再静默无反应，改为弹出「暂不支持保存本地图片」提示

## [0.7.1] - 2026-11-21

### 优化

- **顶栏文件名放大一档**：标签页里的文件名从 12px 提到 13px，与整体字阶更协调
- **代码块语言标签不再贴角**：字号从 11px 提到 12px，向外留出间距并改为圆角细边，不再挤在左上角
- **夜灯主题代码块底色下沉**：改为比正文画布略暗，与其余主题一致，不再是发亮的一块

### 修复

- **右键「使用 ErgeMD 打开」冷启动打不开文件**：启动时不再让标签恢复冲掉刚打开的文件，首次冷启动即可正确打开
- **Word 导出文件名不再固定为 export.docx**：默认取当前文档同名、同目录，改后缀为 .docx
- **更新日志全部展开后可以滚动**：条目区最高 340px（或视口 46%），超出部分在卡片内滚动，不再被窗口底边裁掉；「收起明细」固定在列表下方

## [0.7.0] - 2026-11-19

### 新增

- **快捷键总览弹窗**：标题栏新增键盘图标，点按或按 `Ctrl+K` 随时查看全部快捷键；欢迎页与弹窗共用同一份快捷键数据
- **侧边栏目录改为按层加载**：打开文件夹只读第一层，展开时才读下一层，几万文件的文件夹不会一次性塞进界面
- **侧边栏可按文件名筛选**，回车直接打开第一条结果
- **侧边栏「定位当前文件」**：打开面板时自动展开目录并滚动到正在阅读的文件
- **侧边栏记住展开状态与宽度**，重启应用后保持

### 优化

- **关于页改版**：暗纸版式（系统无衬线正文），Logo 放大到 72px、口号先行；标题 / 副标题 / 正文 / 元数据归入 24 / 14 / 12 三档并统一左轴，身份与简介各归其位；GitHub / B站 / 微信居中成行，微信二维码点击展开（Esc 关闭）；去掉特性徽章、发光头像与彩色左竖线卡
- **统一外壳字号阶梯**：规范新增 11 / 12 / 13 / 14 / 16 五档；侧栏搜索计数、快速编辑条、关于页注释与图片预览按钮从 11px 升到 12px，并清理 15px 与 rem 字号游离值
- **文件名自然排序**：「第 2 章」排在「第 10 章」前，文件夹始终排在文件前
- **文件树支持键盘操作**：上下移动、右键展开、左键折叠或回到父级、输入首字母跳转
- **侧边栏与阅读选项面板统一为点空白即收起**：阅读区始终可点可读，不必先关面板
- **滚动条闲置时自动变淡**：不滚动时几乎隐去，滚动时点亮，停止后缓慢渐隐
- **悬停说明改用主题化浮层**：不再出现浏览器自带的带边框提示框，颜色跟随主题
- **侧边栏目录名与筛选框加大左侧留白**：顶层目录不再贴着面板边缘
- **长期阅读更不刺眼**：12 套暗色主题的正文墨色统一收在 L\*85 附近（APCA≈75–80），一级标题封顶 L\*90，不再使用近纯白；夜灯、单色、海风、东京夜色等主题同步生效
- **晨光主题正文字色降一档**：从近黑改为 L\*16 的暖墨，亮色下也少一点「硬对比」；Solarized 浅色微调至同一区间
- **侧边栏文件树行距加大**：每行约 32px，中文文件名不再挤成一团
- **左右面板退出改为渐隐**：关闭时先淡出再滑走（约 360ms），不再瞬间消失；进场仍保持轻快
- **右侧浮动目录展开/收起不再「闪现」**：过渡时长设了下限（展开 200ms、收起 320ms），目录文字与固定图钉改为渐显渐隐，不再瞬间出现/消失
- **性能档位默认自动**：按文档大小与设备能力自动选择，滚动掉帧时自动降一档；不再需要理解三档差别
- **「高级」里的档位卡片换成一行下拉**：自动（推荐）/ 省内存 / 均衡 / 流畅优先，并显示当前自动选中的档位；不再有预览卡与参数表

### 修复

- **最近打开里已被删除的文件**：点击后自动从列表移除并提示「文件已不存在」，不再误报「文件读取失败」
- **不可读的子文件夹不再显示为空**：改为显示错误行并可重试，同一文件夹的其余部分照常可用
- **外部新增 / 改名 / 删除的笔记会及时出现**：切回窗口或重新打开侧边栏即可看到最新列表，不再需要重启
- **右键「在资源管理器中显示」真的可用**：会打开系统文件管理器并选中该文件或文件夹
- **文件树的层级与展开状态可被键盘和读屏正确识别**

## [0.6.1] - 2026-11-18

### 优化

- **更新提示改为一条窄条**：默认不压住正文，点「详情」才展开；展开后按组只显示前 3 条，其余折叠为「还有 N 项」
- **更新卡片配色收敛**：正文改用常规文字色，青色只保留在按钮与进度上；亮色主题改用分主题阴影
- **更新卡片字号与留白加大**：正文 13px、行高 1.75，四周内距放宽；操作按钮去掉胶囊，统一 5px 小圆角
- **实心按钮文字色按主题自动选深/浅**，14 套主题全部达到 4.5:1
- **菜单、提示、错误页与解析失败提示都支持英文界面**（此前这些位置硬编码中文）
- **目录只保留一个 Tab 停靠点**，并标注当前章节；回车/空格仍可跳转
- **性能级别收进「高级」折叠**，参数对照默认收起

### 修复

- **分隔线渐变不再重复 DOM id**：同一文档多条分隔线各自独立
- **关于页去掉重复的 B 站入口**（保留可点击的链接卡）
- **更新卡片支持 Esc 关闭**，关闭时播放 150ms 收起动画
- **设置里可清除「已跳过的版本」**，不必再等下一个版本
- **彩蛋与浮层颜色跟随主题**，不再固定为赛博青
- **「跳过此版本」可撤销**，并移入「更多操作」菜单
- **更新安装中不再隐藏进度**：下载时隐藏「收起」，折叠态也显示百分比
- **亮色主题下更新按钮与说明文字对比度达标**

## [0.6.0] - 2026-11-18

### 新增

- **文件在别处被改写后会提示**：切回窗口看到「文件已在外部更新 · 重新加载」，点击或 `Ctrl/Cmd+R` 重新读取，不会自动打断阅读
- **自动识别文件编码**：GBK / GB18030 / UTF-16 编码的文档不再显示乱码，解码方式不是 UTF-8 时会提示一次
- **大文档也能搜到全文**：长文档使用虚拟滚动时，文内搜索可以命中屏幕外的内容，计数与跳转准确
- **阅读选项可恢复默认排版**：一键回到默认字号、行距、字距、段距与页宽
- **阅读选项点空白处自动收起**：调完设置直接继续阅读，不必再点一次开关

### 优化

- **应用启动即自动检查更新**：无需再等待或手动到「关于」页检查；更新提示卡片视觉重设计，更新内容分组更清晰
- **主题色卡的全部预览色与真实主题一致**
- **亮色主题的标签、选中、表头与代码标签统一为同一种交互色**
- **欢迎页星空跟随当前主题配色**，窗口最小化或切到别处时停止绘制；系统开启「减少动态效果」时只显示静态星空
- **正文层级更清楚**：四到六级标题拉开字号，中文不再出现倾斜的伪斜体，表格与行内代码样式统一
- **底部状态栏的进度更易看清**
- **关于页的版本信息合并为一行**：显示当前版本与检查状态，有新版本时点击直达下载
- **性能级别的说明在英文界面下不再显示中文**
- **阅读选项把字号、行距等常用项排在主题选择之前**

### 修复

- **清空最近打开列表不再连带删除阅读进度**
- **首屏快捷键只列出当前真正可用的组合**，去掉按不出来的项与标错的键
- **最近文件读取完成前不再误报「暂无最近打开的文件」**
- **关于页的二维码弹窗不再被卡片裁切**，「按 Esc 可关闭」真正生效
- **主题与滑块获得键盘焦点时可见**
- **性能级别下拉菜单在窄面板中不再被截断**
- **欢迎页拖拽框可用键盘打开**

## [0.5.0] - 2026-10-23

### 新增

- **思维导图新增「横向逻辑图」布局**：中心节点在左、分支全部朝右展开
- **思维导图配色可选**：阅读选项新增「思维导图样式」，提供品牌分支 / 层级渐变 / 描边 / 经典四种观感
- **浮动目录可固定**：移开鼠标不再自动收起，可用面板图钉、阅读选项开关或 `Ctrl/Cmd+Shift+L` 切换
- **图表悬停高亮**：悬停图元时同类元素淡出、当前项保持清晰，覆盖饼图、甘特图、桑基图、思维导图等 30 余种图表

### 修复

- **图表预览与「另存为 SVG」不再丢失标签文字**
- **万行级文档目录跳转精准落位**，点击后不再需要二次手动滚动
- **虚拟滚动下当前章节高亮不再偏移到相邻章节**
- **多标签页下搜索、清除高亮与全选只作用于当前文档**
- **切换文档不再出现串到别的文档数据的情况**
- **含 `|` 的普通段落不再被误判为表格**（如 shell 管道命令），长文档解析更快
- **阅读进度记录真实字数**（此前恒为 0）
- **导出结果与屏幕所见一致**：HTML / PDF 导出改用阅读视图的渲染结果，标题配色、图表颜色与思维导图中心节点不再和屏幕上不一致
- **PDF 中的图表不再被放大或裁切**：色块与桑基彩带正常显示，图表、表格与公式不再跨页断裂
- **浮动目录观感统一**：面板底色随主题画布，当前章节高亮统一用主题品牌色，固定图钉不再随列表滚走
- **清除各类图表残留的黑色描边**：甘特图网格线、用户旅程图角色圈、架构图节点、C4 关系线、Git 合并箭头、树状图与饼图等位置不再出现默认黑描边
- **甘特图任务条改用品牌色**并自动选取可读文字，不再与分区底色相近而发糊，也不再整块发黑
- **桑基图流量随主题配色**，深色主题下清晰可见，连线不再整体消失
- **Git 图连接处的多余弧线已去除**
- **切换主题后所有图表即时更新**，无需手动刷新
- **看板图卡片在深色主题下文字清晰可读**（不再白底白字）
- **思维导图配色重做**：默认按层级着色（同层同色、层级间色相递进），底色与文字按对比度自动配对，高饱和主题下不再刺眼；节点字号由中心向外逐级递减，长文字自动换行

### 优化

- **大文档打开更快**：目录与渲染共用同一份解析数据，少一轮全文扫描
- **多开文档内存更稳**：仅活动、固定与最近 3 个标签页常驻，切回时自动恢复滚动位置
- **文件树默认折叠**：只展开根层，子目录按需展开
- **初始窗口更大**：1480×920（最小 900×640）
- **阅读选项主题区整理**：移除明暗分组，默认品牌双主题置顶，主题改用意象化命名
- **代码块改用系统等宽字体**：跨平台显示一致，已安装 JetBrains Mono 仍可在设置中选用
- **标题栏支持中键拖拽**
- **图表引擎升级至 Mermaid 12.2.0**：观感与既有渲染保持一致。**注意：新引擎需 Safari 17.4+，macOS 11 Big Sur 及更早版本无法渲染图表**（Windows / Linux 不受影响）

### 安全

- **关闭未使用的资源协议**，进一步收缩攻击面

### 移除

- 移除从未被读写的 workspaces 数据表
- **Gitee 双线分发**：安装包与更新清单只走 GitHub Release 一个来源，不再同步 Gitee 发行版、不再上传 Gitee 附件、更新检测也只查 GitHub 源（源码镜像与 Tag 双平台推送不变）

## [0.4.4] - 2026-09-10

### 新增

- **应用内自动更新**：接入 Tauri 官方 updater——收到更新提示后可直接在应用内下载（带进度条）并静默安装重启，无需再跳转浏览器下载安装包手动重装；更新清单经 GitHub / Gitee 双源分发（静态镜像，不受 API 限流影响），国内用户走 Gitee 通路；所有更新包均经 minisign 签名验证

### 修复

- **GitHub 更新源规避匿名 API 限流**：本机装有 GitHub CLI（gh）并登录时，更新检查自动复用其登录凭证（认证额度 5000/h 且独立于匿名共享出口 IP 的 60/h 额度）；未安装 gh 时静默回退匿名请求

## [0.4.3] - 2026-09-10

### 新增

- **更新卡片**：收到更新提示时可直接查看新版本的变更摘要（按「安全/新增/修复」分类展示条目、发布日期），支持立即下载（平台安装包直链）、查看完整日志与「跳过此版本」（该版本不再提醒）；关于页手动检查更新后卡片自动展开

### 安全

- **修复 Markdown 渲染 XSS 攻击链**：文档中的原始 HTML 现在经过 sanitize 白名单消毒（保留维基链接、callout、任务列表、行内样式等正常功能所需属性）；Mermaid / PlantUML / SVG 预览的渲染结果统一过 DOMPurify；Mermaid `securityLevel` 从 `loose` 收紧为 `strict`；生产环境 CSP 移除 `unsafe-eval`
- **修复导出 HTML / PDF 中的 XSS 载体**：导出管线中原始 HTML 块此前不经消毒直接输出，恶意文档导出的 HTML/PDF 文件在浏览器打开即可执行脚本；现导出路径与阅读路径使用同等消毒策略，行内 img/a 放行时仅重建安全属性（alt/src/href）
- **webview 文件写入增加类型白名单**：`write_file` / `write_binary_file` 仅允许写入文档与图片类型（md / html / svg / docx / pdf / 图片等），`export_pdf` 校验 `.pdf` 后缀，防止被入侵的渲染进程覆写系统可执行文件
- **收窄插件权限面**：移除前端从未使用的 fs 插件（npm 包、Rust 注册与 9 项 `fs:*` capabilities 一并清理）
- **依赖安全更新**：vitest 升级至 3.2.7（修复 Vitest UI 任意文件读取漏洞）、mermaid 升级至 11.16.1（修复 5 项渲染相关安全漏洞）、sharp 0.35，以及 h2 / quick-xml 等 Rust 传递依赖修复

### 修复

- **修复更新检测双源皆败导致永远提示「已是最新版」**：① Gitee 源此前请求了不存在的 `/releases/latest` 端点（恒 404，0.4.1 曾记录修复但实际未落地），改用列表接口按创建时间倒序取第一条；② 双源均不可达（GitHub 匿名 API 限速 / Gitee 仓库无 release / 网络不可达）时如实返回错误，关于页手动检查会提示「检查更新失败」而非谎报最新版，自动检查保持静默不打扰
- **工作区包含符号链接循环或超深目录时不再崩溃**：文件树扫描增加 32 层深度限制与路径去重，命中时该分支按空目录返回而非栈溢出
- **打开字体设置时界面不再卡顿**：系统字体枚举移入后台线程执行
- **包含超大远程图片的文档不再可能耗尽内存**：远程图片加载增加 20MB 大小上限（响应头预检 + 实际字节数兜底）

### 移除

- 清理约 870 行无引用的死代码（含 4 个未接线的 Obsidian 组件）与 40 条无引用的界面文案（中英同步），减小安装包体积

## [0.4.2] - 2026-07-23

### 修复

- **titleBar.pin 显示标签名**：`titleBar` 对象缺失 `pin` / `unpin` i18n key，`t()` 回退返回 key 字面量导致 tooltip 显示 `titleBar.pin`。补齐 `zh-CN.json` / `en-US.json` 的 `pin` / `unpin` 字段；`TitleBar.tsx` 根据 `isPinned` 状态动态切换 i18n key。同步修复 `EasterEgg.tsx` 中 `about.easterEggClose` key 缺失问题
- **导出 HTML 文件名硬编码为 "export"**：`export.ts` 的 `exportHtml` 使用硬编码 defaultPath。改为从 `useFileStore` 读取 `currentFilePath` 提取文件名作为默认保存名
- **内容块编辑窗口未锁定视口**：`QuickEdit.tsx` 监听了 scroll 事件导致编辑窗口跟随目标元素滚动。移除 scroll 监听，仅在 mount + resize 时计算位置；目标元素脱离 DOM 时跳过更新保持当前位置
- **导出 HTML 时 Mermaid 图表 6.1-6.12 未渲染**：虚拟滚动 + 懒加载导致视口外的 Mermaid block 未触发 `IntersectionObserver`，导出时 DOM 中只有占位符。`export.ts` 新增 `renderUnrenderedMermaidBlocks`，在生成 HTML 前遍历 `.mermaid-block[data-raw]` 调用 `renderMermaidForExport` 补救渲染
- **Admonition 提示框 emoji 图标丢失**：`obsidian.css` 的 `.obsidian-callout-icon` 样式不足且部分 Unicode 映射错误。调整 `display: inline-flex` 布局，新增 `::before` 伪元素规则，修正 `clipboard-list` / `flame` / `list` 等图标的 Unicode 码位
- **安装版右键打开 MD 文件只弹窗口不加载文档**：(1) 引入 `tauri-plugin-single-instance` 处理热启动场景——已运行实例收到新进程的 argv 转发，emit `file-opened` 事件给前端；(2) 冷启动场景 `setup` 中通过 `std::env::args_os()` 提取文件路径存入 `AppState.pending_file`，前端 mount 后调用 `get_pending_file` 命令主动拉取；(3) 移除冷启动 `emit`（webview 未就绪必然丢失）
- **Vite dev server 端口 1420 被 Hyper-V 保留**：Windows 上 Hyper-V 动态保留端口范围包含 1420，导致 `EACCES` 启动失败。`vite.config.ts` 与 `tauri.conf.json` 的 dev 端口从 1420 改为 5173

## [0.4.1] - 2026-06-12

### 修复

- **QuickEdit 保存失败"未找到匹配文本"**：ZenUML / Mermaid / PlantUML / Callout 等块级元素双击编辑后保存时，行尾 CRLF/LF 混用或空白规范化导致字符串 `replace` 找不到原文。新增 `quickEditLines.ts` 工具函数实现按行号精确定位替换；`LazyMermaidBlock`、`LazyPlantUMLBlock`、`ObsidianCallout` 均已集成；`useQuickEdit` 在行号可用时优先走行号定位，否则降级到字符串替换
- **更新检查在网络受限环境下报错"检查更新失败"**：GitHub + Gitee 双 API 同时不可达时不再向上抛出异常，而是静默返回"已是最新版"；同时新增 `release_url` 字段，点击版本徽章跳转到 Release 页面而非直接下载安装包
- **lint 错误**：`generateExportHtml.ts` 正则 `[^\^]` 非法转义；`useKeyboardShortcuts.ts` 空 catch 块
- **macOS 通用 dmg / app.tar.gz 404（2026-06-14 修订）**：`rename-bundle.js` 新增 (1) 把 `.app` 目录打包为 `ErgeMD-v{ver}-macos.app.tar.gz`（命令行解压安装）；(2) 把 `macos-arm64.dmg` 复制为 `macos.dmg` 兜底，让 README 中"通用安装包"链接不再 404（实际仍为 arm64 专用，Intel Mac 暂未提供原生包）。README 中文/英文版同步加注"macOS CI 仅编译 Apple Silicon"

## [0.4.0] - 2026-06-10

### 新增

- **macOS 支持**：ErgeMD 现可在 macOS 11+ 上运行，提供 Apple Silicon 与 Intel 通用 .dmg
- **Linux 支持**：ErgeMD 现可在 Ubuntu 22.04+ / Debian 12+ 上运行，提供 .AppImage 与 .deb
- **平台检测工具**：`src/utils/platform.ts` 提供统一平台判断；`detectPlatform()` 与 `getPlatformLabel()`
- **更新检查跨平台化**：`update.rs` 按 `target_os` 关键字匹配对应平台资产（Windows NSIS、macOS DMG、Linux AppImage）
- **reveal_in_explorer 跨平台化**：macOS 走 `open -R`，Linux 走 `xdg-open`，Windows 保持 `explorer /select,`
- **单元测试基础设施**：Vitest（前端） + cargo test（Rust）双层测试套件，CI 强制跑测试

### 变更

- **PDF 导出**：macOS / Linux 走系统打印对话框（用户需手动选择「存储为 PDF」）；Windows 仍走 WebView2 PrintToPdf
- **TitleBar**：macOS 上隐藏自绘最小化 / 最大化 / 关闭按钮，避免与系统红绿灯冲突
- **tauri.conf.json**：`bundle.targets` 扩展为 `["nsis", "app", "dmg", "appimage", "deb"]`，启用三大平台打包
- **release.yml**：从单平台 Windows 扩展为 4 平台矩阵（Windows x64 / macOS arm64 / macOS x64 / Linux x64）
- **rename-bundle.js**：按 `process.platform` / `BUILD_PLATFORM` 环境变量分流，支持 .app / .dmg / .AppImage / .deb

### 备注

- 跨平台首版 **不启用** macOS 代码签名（免费软件策略），用户需右键 → 打开绕过 Gatekeeper

### 修复

- 浮动目录在 ZenUML 章节下错位：@mermaid-js/mermaid-zenuml 插件通过 `vite-plugin-css-injected-by-js` 注入的 @zenuml/core 内部 CSS 含一条未分层的 `*, ::before, ::after { --tw-translate-y: 0; }` 通用选择器，优先级高于主机 Tailwind v4 的 `@layer utilities` 工具类，会把 `--tw-translate-y` 重置为 0，导致 `.-translate-y-1/2` 失效，nav 从 50% 顶部开始渲染后延伸到右下角。FloatingTOC 的 `-translate-y-1/2` 改用内联 `transform: translateY(-50%)` 解决；同类隐患的 `SearchBar` / `UpdateChecker` 的 `-translate-x-1/2` 一并替换为内联 `transform: translateX(-50%)`
- 关于页「检查更新失败，请检查网络后重试」误报：定位到三层叠加的 bug——(1) Gitee Open API 没有 `/releases/latest` 子路径（GitHub 才有），端点 404；(2) 仓库仅有 tag 无 release，`/releases` 列表为空时旧代码按对象解析返回空字段；(3) GitHub 匿名 API 60/h 限速在 dev 反复触发下耗尽，统一返 403。三处分别修复：Gitee 改用 `/releases?per_page=1&page=1&direction=desc` 列表接口取第一条，空数组视为"无 release"返 Err 让 `pick_latest` 降级；GitHub 403 解析 `x-ratelimit-remaining` / `x-ratelimit-reset` 头，限速时（remaining=0）返"约 X 分钟后重置"的明确提示，区分于其他 403；同步修复 `pick_latest` (Ok, Ok) 分支用 `is_newer_version(gh, gi)` 选较小版本号的语义误用，调换参数为 `is_newer_version(gi, gh)` 改为选 max

## [0.3.7] - 2026-06-10

### 变更

- Windows 安装包构建移除 MSI 产物：`tauri.conf.json` 的 `bundle.targets` 由 `["nsis", "msi"]` 改为 `["nsis"]`，CI 仅产出 NSIS 安装包与便携 zip；降低构建时间与发布体积（MSI 用户群体极少，且企业批量部署场景未启用）
- 更新检查默认下载链接改为 NSIS 安装包：Rust 端 `pick_msi_download_url` 重命名为 `pick_nsis_download_url`，优先匹配 `*setup.exe` 资产（NSIS 安装包），其次回退到 `*-portable.zip`（便携版），最后回退到 release html_url；不再解析 `.msi` 资产

## [0.3.6] - 2026-06-10

### 新增

- Mermaid 集成 ZenUML 外部插件：新增 `@mermaid-js/mermaid-zenuml@0.2.3` 依赖，实现 6.15 节 ZenUML 序列图的原生渲染；`MermaidDiagram` 通过 `ensureZenumlRegistered()` 在 `mermaid.initialize()` 之前幂等注册插件，仅检测到 `zenuml` 关键字时按需懒加载 `@zenuml/core`
- Mermaid 升级至 11.15.0：内置 Event Modeling 事件建模图支持，6.23 节 `eventmodeling` 关键字可直接渲染（无需外部插件）
- MermaidDiagram 主题类型扩展：补全 `ChartColors.zenuml`（text / border / bg）与 `getMermaidColors()` 的 CSS 变量透传；同步透传基础 fontColor / fontFamily，确保 ZenUML 与全局主题风格一致
- MermaidDiagram 主题适配：新增 ZenUML 与 Event Modeling 主题变量映射（`mermaid-zenuml.css` / `mermaid-eventmodeling.css`），通过 SVG 后处理注入 `!important` 规则覆盖 ZenUML 插件硬编码的内联颜色
- 主题 CSS 变量补全：为 ZenUML 新增 `--mermaid-zenuml-lifeline` / `--mermaid-zenuml-message` 变量，为 Event Modeling 新增 15 个 `em*` 系列变量（ui / processor / readmodel / command / event 五类 box、关系线、泳道、箭头）

### 变更

- `vite.config.ts` 的 `chunkSizeWarningLimit` 由 600 提升至 6500：ZenUML 外部插件引入的 `@zenuml/core@^3.47.0` 依赖较大，mermaid chunk 从 ~1MB 膨胀至 ~6MB；仅消除构建警告，产物体积实际未变
- `UNSUPPORTED_DIAGRAM_TYPES` 清空：移除 `zenuml` 与 `eventmodeling` 标记，对应图表均已支持
- `MarkdownSyntaxExample.md`：6.15 节 ZenUML 与 6.23 节事件建模图说明由「暂不支持」更新为「支持说明」

### 修复

- 主题适配后 ZenUML 消息线不可见：`.fragment-border` 原始 CSS 为 `fill: none`（透明），主题适配误将其 `fill` 改为不透明背景色导致遮挡消息线；恢复 `fill: none` 并保留 `stroke` 主题适配

## [0.3.5] - 2026-06-06

### 新增

- 关于页版本号右侧新增最新版本徽章：AboutPage 打开时自动调用 `forceCheckUpdate` 检测，发现新版本时在「↻」右侧显示绿色 `↑ v{latestVersion}` 徽章，点击直接打开最新版的 MSI 安装包下载链接
- ToastMessage 新增 `action` 字段：Toast 可携带可点击的按钮（如「下载」），点击调用 `openUrl` 打开外部链接
- 更新检查结果增加 `download_url` 字段：Rust 端 `fetch_github_latest` / `fetch_gitee_latest` 从 release 的 `assets` 中优先匹配 `.msi` 文件的 `browser_download_url`，未命中时 fallback 到 release 页面 `html_url`

### 修复

- 关于页点击「↻」后无可见反馈：检测到新版本时显式设置 `latestAvailable` state，让右侧徽章立即出现；同时 Toast 提示文本可携带「下载」action 按钮

## [0.3.4] - 2026-06-06

### 修复

- 远程图片无法渲染：新增 `fetch_remote_image_as_data_url` 后端命令，通过 Rust reqwest 客户端代理下载远程图片并转为 base64 data URL，绕过 Tauri WebView 的 CORS、防盗链和网络限制；前端 `ContextMenuImage` 组件对 `http` 开头的图片 src 改走后端代理，后端失败时 fallback 为 WebView 直接加载

## [0.3.3] - 2026-06-04

### 新增

- 关于页版本号旁新增「↻」手动检查更新按钮：点击立即触发 `check_update` 后端命令，绕过 24h 缓存限制，解决客户端因缓存窗口内不重新检查而错过新版本提示的问题
- 新增 `forceCheckUpdate` 工具函数：从 `UpdateChecker` 模块导出，可被任意组件复用触发一次强制更新检查

### 修复

- Toast 通知不可见：移除 `ToastItem` 内联样式中覆盖动画终态的 `opacity: 0` / `transform: translateX(20px)`，让 `toast-enter` 关键帧的 `forwards` 模式正常生效
- Toast 被关于页遮罩遮挡：Toast 容器 z-index 由 `z-50` 提升到 `z-[400]`，确保能盖过 `AboutPage` 的背景遮罩（z-100）和二维码弹窗（z-300）

## [0.3.2] - 2026-06-04

### 修复

- 欢迎页最近打开单条关闭失效：新增 `delete_recent_file` 后端命令，关闭单条记录时同步删除数据库记录，刷新后不再恢复

## [0.3.1] - 2026-06-01

### 新增

- PDF 导出独立管线：从复用阅读组件改为从 Markdown 原文直接生成完整 HTML，不再依赖虚拟滚动/IntersectionObserver/懒加载等阅读场景逻辑
- PlantUML 导出渲染：新增 `renderPlantUmlForExport` 函数，复用组件内串行队列渲染 SVG
- F12 彩蛋恢复：恢复按 F12 打开彩蛋页面的快捷键功能

### 修复

- PDF 导出图表不渲染：彻底解决 Mermaid 和 PlantUML 图表在 PDF 导出中不显示的问题（包括序列图、类图、活动图、状态图、用例图等全部 16+ 类型）
- PDF 多文档导出错误：从 `useFileStore.getState().currentContent` 获取当前文档内容，而非 `document.querySelector`（之前永远选到第一个 Tab 的内容）
- PDF 导出性能优化：渲染 HTML 与弹出保存位置对话框并行进行（`Promise.all`），用户选位置的时间"隐藏"在渲染时间中
- 内联 Markdown 解析：图片正则先于链接正则执行，解决带链接的图片语法 `[![alt](src)](url)` 被错误解析为纯链接的问题
- 内联 Markdown 转义：`renderInlineMarkdown` 先匹配正则再 HTML 转义，解决 `\[!NOTE]` 等转义语法被误解析为链接的问题
- Obsidian Callout 图标不显示：修复示例文档中 Admonition 提示框因转义语法 `\[!NOTE]` 导致 callout 检测失败、图标无法渲染的问题
- Obsidian Callout 转义兼容：检测正则增加对 `\[!TYPE]` 转义写法的兼容支持
- 阅读器代码块字体不跟随缩放：移除 `<pre>` 元素的 `text-[13px]` 硬编码，改为 `0.9em` 相对单位使代码块字号跟随阅读设置缩放

### 变更

- PDF 导出重构：`exportPdf.ts` 重写，调用 `generateExportHtml` 从 Markdown 原文生成完整静态 HTML（含所有 Mermaid/PlantUML SVG、KaTeX 公式），通过 WebView2 PrintToPdf 生成 PDF
- 导出模块清理：删除 `exportMode.ts`，移除 `setExportMode`、`forceNonVirtual`、`export-mode-change` 等脏补丁，`ReadingArea.tsx` 恢复干净的虚拟滚动逻辑
- `generateExportHtml.ts` 重构：删除无用的 `escapeInlineMarkdown` 函数，`escapeHtml` 更名为 `escapeForHtml`，内联 Markdown 解析顺序调整为图片 → 链接 → 粗体/斜体/删除线/代码 → 最终转义
- PDF 导出菜单优化：黑白模式标记为"推荐"并放在带样式模式之后

### 移除

- `exportMode.ts` 文件：导出不再依赖虚拟滚动控制

## [0.3.0] - 2026-05-31

### 新增

- PlantUML 图表支持：新增 `@plantuml/core` 渲染库，支持 16+ 图表类型（序列图、类图、活动图、组件图、状态图、对象图、用例图、部署图、时序图、网络图、ER 图、思维导图、WBS 工作分解结构、JSON/YAML 可视化）
- PlantUML 右键菜单：支持 SVG 预览、编辑图表功能
- PlantUML 串行渲染队列：解决 `@plantuml/core` 全局变量导致的并发冲突
- Word 导出功能：支持将 Markdown 文档导出为 `.docx` 格式
- PDF 导出优化：重构导出逻辑，使用 HTML 中转 + WebView2 PrintToPdf API 替代 `window.print()`，支持带样式/黑白双模式，支持分页和颜色保护
- 自动更新检查器：新增 `UpdateChecker` 组件，支持检查应用更新
  - 双平台检测：同时查询 GitHub 和 Gitee 最新 Release，取版本号更高者
  - 每天一次：启动时检查距上次检测是否超过 24 小时
  - 一键下载：点击「下载」按钮直接打开 Release 页面

### 修复

- PlantUML 暗黑主题适配：通过 `injectThemeStyles()` 函数向 SVG 内部注入主题样式，解决外部 CSS 无法覆盖内联样式的问题
- PlantUML 时序图/网络图/甘特图/Wireframe 渲染失败：确认 `@plantuml/core` 支持的图表类型，替换不支持的图表为替代方案（WBS 图、用例图）
- PlantUML 并发渲染问题：实现串行渲染队列，确保同一时间只处理一个渲染任务
- PlantUML `viz-global.js` 加载失败：通过动态创建 `<script>` 标签加载 UMD 模块
- Word 导出失败：修复 `exportDocx.ts` 中的兼容性问题
- i18n 翻译 key 缺失：补充 `common.preview`、`common.edit`、`common.cancel`、`common.save`、`quickEdit.unsavedWarning`、`quickEdit.unsaved`、`quickEdit.synced`、`reader.preview` 等翻译

### 变更

- Markdown 解析逻辑：`parseMarkdownBlocks()` 新增 PlantUML 代码块识别（`plantuml`/`puml`）
- 导出模块重构：`export.ts` 重构导出逻辑，统一处理流程
- i18n 国际化：更新中英文语言文件

### 细节优化

- 状态栏优化：显示当前编辑状态
- 阅读体验优化：MarkdownBlockView 组件增强

## [0.2.2] - 2026-05-29

### 细节优化

## [0.2.1] - 2026-05-29

### 修复

- YAML Frontmatter 解析：移除对 `gray-matter` 库的依赖，该库在浏览器环境中不可用（依赖 Node.js Buffer），改用手动解析方案
- YAML Frontmatter 渲染：修复解析失败时显示原始内容的问题
- 目录生成：添加 frontmatter 区域跳过逻辑，防止 frontmatter 字段被错误识别为标题

## [0.2.0] - 2026-05-29

### 新增

- Obsidian Callout：支持 13 种内置类型（note/abstract/info/todo/tip/success/question/warning/failure/danger/bug/example/quote）及别名映射，支持自定义标题、可折叠（+/-）、嵌套渲染
- Obsidian Wikilink：支持 `[[note]]`、`[[note|text]]`、`[[note#heading]]`、`[[note#^blockId]]`、`[[#heading]]` 格式解析与渲染
- Obsidian Embed：支持 `![[file]]` 内嵌引用，按扩展名自动识别图片/PDF/音频/视频/笔记类型，图片加载失败时显示 fallback
- Obsidian 高亮语法：`==text==` 渲染为 `<mark>` 标签
- Obsidian 注释语法：`%%text%%` 渲染时自动隐藏
- Obsidian 块 ID：`^block-id` 渲染为不可见锚点
- Obsidian Frontmatter：YAML frontmatter（`---` 包裹）识别为独立 block 并格式化渲染
- Obsidian 按需加载：`useObsidianModule` hook 仅在检测到 Obsidian 语法时激活组件覆盖，普通 Markdown 文件零开销
- 代码块保护：预处理函数自动保护 fenced code 和 inline code 内容不被误替换
- 14 个主题适配：每个主题添加 13 个 `--obsidian-callout-*` CSS 变量，Callout 颜色跟随主题切换

### 变更

- 移除旧版 Admonition 系统（9 种类型、内联检测逻辑），由 Obsidian Callout 模块完全替代
- `MarkdownBlockType` 新增 `frontmatter` 类型
- `parseMarkdownBlocks()` 两套解析逻辑均支持 frontmatter block 识别

## [0.1.1] - 2026-05-22

### 修复

- 文件关联打开失败：Windows 冷启动时 `tauri://file-open` 事件不触发，添加命令行参数解析作为兜底
- 欢迎页最近文件不显示：`init_database` 与 `get_recent_files` 存在竞态条件，添加 `dbReady` 状态同步

### 变更

- README.md 新增"从源码构建"和"下载"章节，完善开源文档

## [0.1.0] - 2026-05-16

### 新增

- Markdown 渲染：GFM、数学公式（KaTeX）、代码高亮、Mermaid 图表、任务列表
- 阅读体验：虚拟滚动、进度追踪、14 种主题
- 工作区管理：多标签页、文件树
- 导出功能：HTML、DOCX、PDF
- 浮动目录（TOC）：自动生成章节导航
- 专注模式：沉浸式阅读
- 右键菜单：复制、编辑、导出、图片/链接/代码块专属操作
- 快速编辑：双击段落编辑
- 文件关联：支持 `.md` 和 `.markdown` 文件
- 全局快捷键：窗口管理、标签导航、阅读控制
