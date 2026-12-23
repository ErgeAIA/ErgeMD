# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.8.0] - 2026-12-23

### Changed

- **Much faster opening, scrolling, search and editing for large documents**: added a Rust document session (`DocumentStore`) that owns full-text reads, line indexing, paged reads, range replacements, search and word counts; large documents are parsed and rendered page by page, QuickEdit saves no longer cross IPC with the whole document, non-resident tabs release their session and reopen it on demand, and `read_file` now reads in a blocking worker while returning line count and mtime in one call
- **Only load what the first screen needs**: the reading area, Markdown renderer stack, KaTeX math, code highlighting, and Mermaid / PlantUML diagrams now load as on-demand chunks, so startup no longer parses heavy runtimes; build-time assertions guard lazy loading against regressions
- **Faster, lighter search**: the first page of matches and total count return in one request, remaining matches load on demand while scrolling; Rust accelerates ASCII case-insensitive scanning, large-document search debounce is tighter, and stale deep-line jumps are cancelled / merged
- **Large heading lists no longer slow down reading**: the floating TOC is virtualized to render only visible items; a 10,000-line document enters the virtual view on the first frame, auto profile subscriptions are unified, the TOC is ready in about 1.1 seconds, and scrolling no longer triggers whole-view re-renders
- **Lower-memory export with a size guard**: export mode skips the `data-raw` encoded copy of ordinary blocks; whole-document HTML / PDF (including grayscale) / DOCX exports are limited to 15,000 lines and abort with a notice above that, avoiding memory spikes or crashes on huge documents
- **Lightweight editing now uses an in-place source editor**: Markdown blocks, code blocks, and Mermaid / PlantUML editing share a monospace source editor with real document line numbers, syntax highlighting (including dedicated Mermaid / PlantUML coloring), active-line indication, and horizontal scrolling instead of bare textareas and fixed overlays
- **Optional line numbers in reading mode**: a new "Show line numbers" toggle switch (off by default) and the "Pin TOC" option now use click-to-toggle switches; when enabled, each block's source start line is displayed in the left gutter in both normal and virtual reading views, skipping blank lines; edit mode keeps line numbers always on, and export mode omits them
- **Shared compilation cache is opt-in**: sccache is off by default and only enabled with `ERGEMD_USE_SCCACHE=1`, avoiding intermittent local compilation failures during development

### Fixed

- **Smooth floating-TOC jumps to the target heading**: a single scroll controller now reads the live target each frame and follows a continuous decelerating trajectory that converges without overshoot; Mermaid / PlantUML rendering pauses during the jump, removing end-of-scroll stutter, back-and-forth aiming and hard snaps; small-document TOC highlighting no longer lags one section behind
- **10,000-line document opening stutter, slow TOC generation and scroll reset**: fixed mismatched auto-profile configuration between the app shell and reading area, and scroll position being reset when scrolling switched render modes; virtual mode no longer updates state every frame, and the TOC highlights by rendered blocks and appears on the first frame
- **Misplaced chart context menu in virtual lists**: Mermaid / PlantUML "Edit diagram" menus and SVG previews now portal to the top level with viewport coordinates, so the virtual row's `transform` no longer drags `position: fixed` menus to the bottom-right
- **Markdown dividers restored to a smooth gradient**: the previous 2px-tall lens-shaped SVG path rasterized into three color bands; dividers now use a CSS linear gradient from accent cyan to accent purple, staying continuous across themes and exports
- **Code block, link and image edits now really save**: code block editing no longer shows a false success toast, and link / image edits no longer only update in-memory state; all three replace the Markdown source, write it to disk and refresh the rendered view, keeping the editor / dialog open with an error notice when saving fails
- **Restored padding swallowed by the global reset and enlarged edit controls**: removed the unlayered `*` reset that overrode Tailwind utilities, so toolbar, button, input and toast padding work again; edit toolbars are 44px tall with 36px action buttons, edit and dialog text is at least 12px, unsaved state uses an amber bold dot, and shortcut hints collapse in narrow windows
- **Link / image edit dialogs unified as themed dialogs**: portaled to the top level, with gradient glow buttons and heading style leakage removed; inputs are 38px, the close button 32px, and save / cancel buttons 36px, matching the rest of the dialogs
- **Chart edit previews no longer overflow or cover controls**: Mermaid / PlantUML edit toolbars match the shared edit toolbar, previews are width-constrained with independent horizontal scrolling inside the card, and the "click chart to zoom" hover hint is hidden while editing

## [0.7.3] - 2026-12-08

### Fixed

- **Wheel zoom in image/SVG previews no longer scrolls the article underneath**: the zoom handler used React synthetic events, which cannot block native scroll listeners; it now uses a native listener that fully stops propagation

## [0.7.2] - 2026-12-08

### Changed

- **Dialog and tooltip surfaces follow the theme**: the shortcuts dialog, hover hints, image preview toolbar and other overlays are no longer a neutral gray matching the page; they derive from the code block background and sit one step lighter than the reading canvas

### Fixed

- **Small captions inside dialogs are more legible in Night Lamp and Solarized Light**: explanatory text on overlay surfaces now clears 4.5:1
- **`Ctrl+Alt+O` now actually opens a folder**: the shortcut used to be swallowed by the open-file branch and was unreachable from the keyboard; it now opens the folder picker directly
- **Image preview "save" explains itself when unsupported**: saving a local image no longer fails silently and instead shows a "saving local images is not supported yet" toast

## [0.7.1] - 2026-11-21

### Changed

- **Larger file names in the tab bar**: tab labels go from 12px to 13px to sit more naturally in the type scale
- **The code block language tag no longer hugs the corner**: up from 11px to 12px, with padding and a rounded hairline border
- **Darker code block background in Night Lamp**: now slightly deeper than the reading canvas like the other themes, instead of a lighter slab

### Fixed

- **"Open with ErgeMD" opens the file on a cold start**: startup tab restore no longer overrides the passed-in file, so the associated document opens the first time
- **Word exports use the document's name instead of a fixed export.docx**: the save dialog defaults to the source file's name and folder with a .docx extension
- **The full changelog now scrolls inside the update card**: the list caps at 340px (or 46% of the viewport) and scrolls instead of being cut by the window edge; "show less" stays pinned under the list

## [0.7.0] - 2026-11-19

### Added

- **A shortcuts overview dialog**: a keyboard icon in the title bar, or `Ctrl+K` anywhere, shows every shortcut; the welcome page and the dialog share one source of truth
- **The sidebar folder tree loads one level at a time**: opening a folder reads only its first level and reads deeper levels on expand, so folders with tens of thousands of files no longer load in one go
- **Filter the sidebar by file name**, with Enter opening the first result
- **"Reveal current file" in the sidebar**: opening the panel expands the folders and scrolls to the file you are reading
- **The sidebar remembers expanded folders and its width** across restarts

### Changed

- **The About page is redesigned**: a dark-paper layout with system sans-serif body, a 72px logo and the slogan first; title / subtitle / body / metadata now sit on a 24 / 14 / 12 scale sharing one left edge; identity and bio each have their place; GitHub / Bilibili / WeChat are centered in one row, and the WeChat QR opens on click (Esc closes); feature chips, the glowing avatar and the colored left bars are gone
- **One shell type scale**: the spec now defines 11 / 12 / 13 / 14 / 16; sidebar result counts, the quick-edit bar, About captions, and image preview buttons move from 11px to 12px, and stray 15px / rem font sizes are gone
- **Natural file name sorting**: "Chapter 2" now comes before "Chapter 10", and folders always come before files
- **Keyboard navigation in the file tree**: move with the arrows, expand right, collapse or jump to the parent left, and jump by typing the first letters
- **Scrollbars fade out when idle**: nearly invisible at rest, light up while scrolling, and fade back slowly
- **Hover hints use a themed layer** instead of the browser's own bordered tooltip, and follow the active theme
- **More left padding in the sidebar**: folder names and the filter field no longer hug the panel edge
- **Easier on the eyes over long sessions**: body ink across the 12 dark themes now sits around L\*85 (APCA ≈75–80), and H1 caps at L\*90 — no more near-pure white headings
- **Softer body ink in Morning Light**: the near-black body ink moves to a warm L\*16, and the Solarized light theme is nudged into the same band
- **Roomier file tree rows**: about 32px per row, so Chinese file names no longer feel cramped
- **Side panels fade out on close**: they now fade while sliding away (~360ms) instead of vanishing instantly; opening stays quick
- **The floating TOC no longer flashes on hover**: expand/collapse now has a duration floor (200ms open, 320ms close), and its labels and pin badge fade in and out instead of mounting instantly
- **Performance level is now automatic by default**: chosen from document size and device capability, dropping one step if scrolling stutters
- **The Advanced card is now a single select**: Auto (recommended) / Memory saver / Balanced / Fluency first, with the current automatic choice shown; the preview card and parameter table are gone

### Fixed

- **Deleted files in the recent list**: opening one now removes it from the list with a "file no longer exists" notice instead of a misleading read error
- **An unreadable subfolder no longer shows as empty**: it shows an error row with a retry, and the rest of the folder keeps working
- **Notes added, renamed, or deleted outside the app show up promptly**: return to the window or reopen the sidebar to see the latest list — no restart needed
- **"Reveal in File Explorer" actually works now** and selects the file or folder (it used to do nothing)
- **Screen readers and the keyboard can identify tree levels, sibling counts, and expanded state**

## [0.6.1] - 2026-11-18

### Changed

- **The update notice is now a narrow bar** that does not cover the text; details expand on demand, and each group shows its first 3 items with the rest folded into "+N more"
- **The update card uses far less accent color**: body text is regular ink, accent stays on the button and progress bar, and light themes get their own shadow
- **Larger type and more breathing room in the update card**: 13px body at 1.75 line height, wider padding, and buttons are 5px rounded instead of pills
- **Filled buttons pick a light or dark label per theme**, all 14 themes now clear 4.5:1
- **Menus, toasts, the error screen and parse failures are localized** (these were hardcoded Chinese before)
- **The table of contents keeps a single Tab stop** and marks the current section; Enter/Space still jumps
- **The performance level moves under "Advanced"** with its parameter table collapsed by default

### Fixed

- **Gradient rules no longer duplicate DOM ids** — each thematic break owns its own gradient
- **Removed the duplicate Bilibili entry on the About page** (the clickable card stays)
- **The update card closes with Esc** and plays a 150ms exit
- **Skipped versions can be cleared from settings** instead of waiting for the next release
- **The easter egg and its popups follow the theme** instead of a fixed cyber-cyan
- **Skipping a version can be undone** and moved into a "more" menu
- **Install progress is no longer hidden**: "collapse" disappears while downloading, and the narrow bar shows the percentage
- **Update button and note text meet contrast in light themes**

## [0.6.0] - 2026-11-18

### Added

- **A heads-up when the file changes on disk**: returning to the window shows "File changed on disk · Reload"; click it or press `Ctrl/Cmd+R` to reread, without interrupting your reading
- **Automatic encoding detection**: GBK / GB18030 / UTF-16 documents no longer show as garbled text, with a one-time notice when the file is not UTF-8
- **Search the whole document in long files**: with virtual scrolling, search now reaches content off screen and reports accurate counts and jumps
- **Reset typography**: one click returns to the default font size, line height, letter spacing, paragraph spacing and page width
- **The reading options panel closes when you click elsewhere**: finish adjusting and keep reading, no second click on the toggle

### Changed

- **Updates are checked automatically on every launch** — no waiting or manual check from the About page; the update card has been redesigned with clearer change grouping
- **Every theme swatch now shows the theme's real colors**
- **Light themes use one interaction color** for tabs, selection, table headers and code labels
- **The welcome starfield follows the current theme**, stops drawing when the window is minimized or in the background, and renders a static frame when Reduce Motion is on
- **Clearer body hierarchy**: H4–H6 are sized apart, Chinese no longer gets a faux oblique, and table and inline-code styling is consistent
- **The status bar's reading progress is easier to read**
- **The About page shows one version line** with the current build and check state; when an update exists, clicking it goes straight to the download
- **Performance level copy is localized** in the English UI
- **Reading options list font size and line height before the theme grid**

### Fixed

- **Clearing the recent-files list no longer wipes reading progress**
- **The welcome shortcut sheet lists only combinations that actually work**, dropping dead and mislabelled keys
- **No more false "No recent files" before the list has loaded**
- **The About page QR popup is no longer clipped by its card**, and "Press Esc to close" now works
- **Keyboard focus is visible on theme tiles and sliders**
- **The performance-level dropdown is no longer cut off in a narrow panel**
- **The welcome drop zone can be opened from the keyboard**

## [0.5.0] - 2026-10-23

### Added

- **New mindmap "logic" layout**: the root sits on the left with all branches flowing to the right
- **Mindmap styles**: reading options gain a "mindmap style" preference with four looks — brand branch / depth gradient / outline / classic
- **Pinnable floating TOC**: it stays expanded after the mouse leaves; toggle it from the panel pin, the reading-options switch, or `Ctrl/Cmd+Shift+L`
- **Chart hover highlighting**: hovering an element dims its peers while keeping the hovered one crisp, across 30+ chart types including pie, Gantt, Sankey and mind maps

### Fixed

- **Diagram preview and "Save as SVG" no longer lose label text**
- **TOC jumps land precisely in 10k-line documents** — no second manual scroll needed
- **The active TOC entry no longer drifts to a neighbouring section while scrolling**
- **Search, highlight clearing and select-all now act only on the current tab**
- **Switching documents can no longer mix in another document's data**
- **Plain paragraphs containing `|` (e.g. shell pipelines) are no longer misread as tables**, so long documents parse faster
- **Saved reading progress records the real word count** (it was always 0)
- **Exports now match what you see on screen**: HTML and PDF exports are built from the reading view's own output, so heading colors, chart colors and mindmap center nodes no longer differ from the screen
- **Charts are no longer scaled up or cropped in PDF**: color blocks and Sankey bands render correctly, and charts, table rows and formulas no longer break across pages
- **Floating TOC look unified**: the panel background follows the theme canvas, the active section highlights in the theme brand color, and the pin no longer scrolls away with the list
- **Removed leftover black outlines across chart types**: Gantt grid lines, user-journey actor circles, architecture nodes, C4 relationship lines, Git merge arrows, treemaps and pie charts no longer fall back to default black strokes
- **Gantt task bars use the theme brand color** with automatically readable text — they no longer blend into section backgrounds or render as solid black blocks
- **Sankey flows follow the theme palette**, stay visible on dark themes, and no longer disappear entirely
- **Removed stray arcs at Git graph connection points**
- **All charts refresh immediately after a theme switch** — no manual reload needed
- **Kanban card text is readable on dark themes** (no more white-on-white)
- **Mindmap colors reworked**: nodes are colored by level by default (one color per level, hues progressing outward), backgrounds and text are paired automatically for contrast, and font size decreases from the center outward with long labels wrapping

### Changed

- **Large documents open faster**: the TOC and the renderer share a single parse pass instead of scanning the document twice
- **Steadier memory with many open tabs**: only the active, pinned and 3 most recent tabs stay mounted; the rest restore their scroll position when revisited
- **File tree collapsed by default**: only the root level expands, subfolders open on demand
- **Larger initial window**: 1480×920 (minimum 900×640)
- **Reading options tidied**: the light/dark grouping is gone and the default brand-color pair sits at the top; themes now use imagery-based names
- **Code blocks use the system monospace font**: consistent across platforms; JetBrains Mono can still be selected in settings if installed
- **Title bar supports middle-button dragging**
- **Chart engine upgraded to Mermaid 12.2.0**: the existing look is preserved. **Note: the new engine requires Safari 17.4+ — macOS 11 Big Sur and older cannot render charts** (Windows / Linux unaffected)

### Security

- **Disabled an unused asset protocol**, further shrinking the attack surface

### Removed

- Removed the never-read, never-written workspaces table
- **Gitee dual-channel distribution**: installers and update manifests now ship solely through GitHub Releases — no Gitee release sync, no Gitee asset uploads, and update checks query GitHub only (source mirroring and tag pushes to both hosts are unchanged)

## [0.4.4] - 2026-09-10

### Added

- **In-app auto-update**: Integrated the official Tauri updater — when an update is available, download it directly inside the app (with a progress bar) and silently install & restart, no more jumping to the browser to download the installer manually; update manifests are distributed via dual sources (GitHub / Gitee static mirrors, immune to API rate limiting), with domestic users served through the Gitee path; all update packages are verified with minisign signatures

### Fixed

- **GitHub update source now avoids anonymous API rate limiting**: When the GitHub CLI (gh) is installed and logged in, update checks automatically reuse its credentials (5,000 req/h on a dedicated quota instead of the shared 60/h anonymous pool); silently falls back to anonymous requests when gh is absent

## [0.4.3] - 2026-09-10

### Added

- **Update card**: The update notification now shows a summary of what changed in the new version (entries grouped by Security/Added/Fixed, plus the release date), with actions to download now (direct platform installer link), view the full changelog, and "Skip this version" (no more reminders for that version); manually checking for updates from the About page opens the card expanded

### Security

- **Fixed an XSS chain in the Markdown renderer**: Raw HTML in documents is now sanitized against a whitelist (preserving attributes required by wikilinks, callouts, task lists, and inline styles); Mermaid / PlantUML / SVG preview output is sanitized via DOMPurify; Mermaid `securityLevel` tightened from `loose` to `strict`; production CSP no longer allows `unsafe-eval`
- **Fixed XSS carriers in exported HTML / PDF**: Raw HTML blocks in the export pipeline were previously emitted without sanitization, so an exported HTML/PDF file from a malicious document could execute scripts when opened in a browser; the export path now applies the same sanitization as the reading path, and inline img/a passthrough only rebuilds safe attributes (alt/src/href)
- **File type whitelist for webview writes**: `write_file` / `write_binary_file` now only accept document and image types (md / html / svg / docx / pdf / images, etc.), and `export_pdf` validates the `.pdf` extension, preventing a compromised renderer from overwriting system executables
- **Reduced plugin permission surface**: Removed the never-used fs plugin (npm package, Rust registration, and all 9 `fs:*` capabilities)
- **Dependency security updates**: vitest 3.2.7 (fixes Vitest UI arbitrary file read), mermaid 11.16.1 (fixes 5 rendering-related vulnerabilities), sharp 0.35, plus Rust transitive dependency fixes for h2 / quick-xml

### Fixed

- **Fixed update detection silently reporting "already latest" when both sources fail**: ① The Gitee source requested the non-existent `/releases/latest` endpoint (always 404 — the 0.4.1 changelog recorded a fix that never actually landed), now switched to the list API taking the newest entry; ② When both sources are unreachable (GitHub anonymous API rate limiting / no Gitee release / no network), the check now returns a real error — manual checks show a "check failed" notice instead of falsely claiming up-to-date, while automatic checks stay silent
- **No more crashes on symlink loops or deeply nested workspace folders**: The file tree scan now enforces a 32-level depth limit with path de-duplication; affected branches return as empty folders instead of overflowing the stack
- **Font settings no longer freeze the UI**: System font enumeration now runs on a background thread
- **Documents with oversized remote images can no longer exhaust memory**: Remote image loading now enforces a 20MB size limit (response header pre-check plus a fallback on actual bytes)

### Removed

- Removed ~870 lines of dead code (including 4 unwired Obsidian components) and 40 unreferenced UI strings (zh/en in sync), reducing installer size

## [0.4.2] - 2026-07-23

### Fixed

- **titleBar.pin displayed the i18n key literal**: The `titleBar` object was missing `pin` / `unpin` i18n keys, causing `t()` to fall back to the key string. Added `pin` / `unpin` fields to `zh-CN.json` / `en-US.json`; `TitleBar.tsx` now dynamically switches the i18n key based on `isPinned` state. Also fixed the missing `about.easterEggClose` key in `EasterEgg.tsx`
- **Exported HTML filename hardcoded as "export"**: `export.ts`'s `exportHtml` used a hardcoded defaultPath. Now reads `currentFilePath` from `useFileStore` to extract the filename as the default save name
- **Content block edit window not locked to viewport**: `QuickEdit.tsx` listened to scroll events, causing the edit window to follow the target element on scroll. Removed scroll listeners, only calculates position on mount + resize; skips updates when the target element is disconnected from the DOM
- **Mermaid diagrams 6.1-6.12 not rendered in exported HTML**: Virtual scrolling + lazy loading caused off-screen Mermaid blocks to never trigger `IntersectionObserver`, leaving only placeholders in the DOM at export time. Added `renderUnrenderedMermaidBlocks` to `export.ts`, which iterates `.mermaid-block[data-raw]` and calls `renderMermaidForExport` before generating HTML
- **Admonition callout emoji icons missing**: `obsidian.css` had insufficient styling for `.obsidian-callout-icon` and incorrect Unicode mappings. Adjusted `display: inline-flex` layout, added `::before` pseudo-element rules, corrected Unicode codepoints for `clipboard-list` / `flame` / `list` icons
- **Installed version: right-click to open MD file only shows window without loading the document**: (1) Introduced `tauri-plugin-single-instance` for hot-start scenarios — the running instance receives argv from the new process and emits a `file-opened` event to the frontend; (2) For cold-start, `setup` now extracts the file path via `std::env::args_os()` into `AppState.pending_file`, and the frontend pulls it via the `get_pending_file` command on mount; (3) Removed cold-start `emit` (webview not ready, event would be lost)
- **Vite dev server port 1420 reserved by Hyper-V**: Windows Hyper-V dynamically reserves port ranges including 1420, causing `EACCES` on startup. Changed dev port from 1420 to 5173 in `vite.config.ts` and `tauri.conf.json`

## [0.4.1] - 2026-06-12

### Fixed

- **QuickEdit save failure "No matching text found"**: When double-clicking to edit and save block-level elements (ZenUML / Mermaid / PlantUML / Callout), the string-based `replace` failed to find the original text due to CRLF/LF line ending inconsistencies or whitespace normalization. Added `quickEditLines.ts` utility with line-number-based precise replacement; `LazyMermaidBlock`, `LazyPlantUMLBlock`, and `ObsidianCallout` are now integrated; `useQuickEdit` uses line-number positioning when available, falling back to string replacement otherwise
- **Update check fails in network-restricted environments**: When both GitHub + Gitee APIs are unreachable, instead of throwing, the app now silently returns "no update available" (instead of the "check failed" toast); added `release_url` so the version badge opens the release page instead of downloading installer
- **Lint errors**: invalid regex escape in `generateExportHtml.ts`; empty catch block in `useKeyboardShortcuts.ts`
- **macOS universal dmg / app.tar.gz 404 (revised 2026-06-14)**: `rename-bundle.js` now (1) tars the `.app` directory into `ErgeMD-v{ver}-macos.app.tar.gz` for CLI-friendly installs; (2) copies the `macos-arm64.dmg` to `macos.dmg` as a fallback so the README's "universal installer" link no longer 404s (the file is still arm64-only — Intel Mac has no native build). README (CN/EN) explicitly notes "macOS CI builds only Apple Silicon"

## [0.4.0] - 2026-06-10

### Added

- **macOS support**: ErgeMD now runs on macOS 11+, with a universal `.dmg` installer covering both Apple Silicon and Intel
- **Linux support**: ErgeMD now runs on Ubuntu 22.04+ / Debian 12+, with `.AppImage` and `.deb` packages
- **Platform detection utility**: `src/utils/platform.ts` provides a unified `detectPlatform()` and `getPlatformLabel()` helper
- **Cross-platform update check**: `update.rs` matches assets by `target_os` keyword (Windows NSIS, macOS DMG, Linux AppImage)
- **Cross-platform reveal_in_explorer**: macOS uses `open -R`, Linux uses `xdg-open`, Windows keeps `explorer /select,`
- **Unit test infrastructure**: Vitest (frontend) + cargo test (Rust) two-layer test suite, enforced in CI

### Changed

- **PDF export**: macOS / Linux now use the system print dialog (users manually choose "Save as PDF"); Windows still uses WebView2 PrintToPdf
- **TitleBar**: hides the custom minimize / maximize / close buttons on macOS to avoid conflict with the system traffic lights
- **tauri.conf.json**: `bundle.targets` extended to `["nsis", "app", "dmg", "appimage", "deb"]` to enable all three platform bundles
- **release.yml**: expanded from single-platform Windows to a 4-platform matrix (Windows x64 / macOS arm64 / macOS x64 / Linux x64)
- **rename-bundle.js**: branches by `process.platform` / `BUILD_PLATFORM` env to handle `.app` / `.dmg` / `.AppImage` / `.deb`

### Notes

- The first cross-platform release **does not enable** macOS code signing (free-software strategy); users need to right-click → Open to bypass Gatekeeper

### Fixed

- Floating TOC misaligned on the ZenUML section: the `@mermaid-js/mermaid-zenuml` plugin injects @zenuml/core's bundled CSS via `vite-plugin-css-injected-by-js`, which contains an unlayered universal selector `*, ::before, ::after { --tw-translate-y: 0; }` that outranks the host's Tailwind v4 `@layer utilities` rule and resets `--tw-translate-y` to 0, breaking the `.-translate-y-1/2` utility. The nav then starts at the 50% top anchor and extends straight down to the bottom-right corner. FloatingTOC's `-translate-y-1/2` is replaced with an inline `transform: translateY(-50%)`; the same latent risk in `SearchBar` / `UpdateChecker` (`-translate-x-1/2`) is replaced with inline `transform: translateX(-50%)` as well
- "Update check failed, please check your network" misreported in the About page: traced to three layered bugs — (1) Gitee Open API has no `/releases/latest` subpath (only GitHub does), the endpoint returned 404; (2) the repo has tags but no releases, the empty `/releases` list was parsed as an object and yielded empty fields; (3) GitHub's anonymous API limit (60/h) was exhausted by repeated dev-mode checks, all returning 403. All three fixed: Gitee switched to the list endpoint `/releases?per_page=1&page=1&direction=desc` taking the first item, with an empty array treated as "no release" and returning `Err` so `pick_latest` falls back gracefully; GitHub 403 now parses the `x-ratelimit-remaining` / `x-ratelimit-reset` headers, returning a clear "resets in ~X minutes" message on rate-limit hits (remaining=0), distinct from generic 403s; the `pick_latest` `(Ok, Ok)` arm's semantic misuse of `is_newer_version(gh, gi)` (which selected the smaller version, since `is_newer_version(a, b)` means `b > a`) is fixed by swapping to `is_newer_version(gi, gh)` to select the larger version

## [0.3.7] - 2026-06-10

### Changed

- Removed MSI artifact from Windows installer builds: `tauri.conf.json` `bundle.targets` changed from `["nsis", "msi"]` to `["nsis"]`; CI now produces only the NSIS installer and portable zip. Reduces build time and release size (MSI has minimal end-user adoption; enterprise deployment is not enabled)
- Default update-check download URL switched to the NSIS installer: renamed Rust `pick_msi_download_url` to `pick_nsis_download_url`; it now prefers `*setup.exe` assets (NSIS installer), then falls back to `*-portable.zip` (portable build), then to the release html_url; `.msi` assets are no longer parsed

## [0.3.6] - 2026-06-10

### Added

- Mermaid ZenUML external plugin integration: added `@mermaid-js/mermaid-zenuml@0.2.3` dependency, enabling native rendering of the ZenUML sequence diagram (section 6.15). `MermaidDiagram` uses `ensureZenumlRegistered()` to idempotently register the plugin before `mermaid.initialize()`, with on-demand lazy loading of `@zenuml/core` triggered only when the `zenuml` keyword is detected
- Mermaid upgraded to 11.15.0: built-in Event Modeling support, the `eventmodeling` keyword (section 6.23) renders directly without external plugins
- MermaidDiagram theme type extensions: completed `ChartColors.zenuml` (text / border / bg) and the corresponding CSS variable passthrough in `getMermaidColors()`; also passes through base `fontColor` / `fontFamily` to keep ZenUML consistent with the global theme
- MermaidDiagram theme adaptation: added ZenUML and Event Modeling theme variable mappings (`mermaid-zenuml.css` / `mermaid-eventmodeling.css`); SVG post-processing injects `!important` rules to override the ZenUML plugin's hardcoded inline colors
- Theme CSS variable additions: `--mermaid-zenuml-lifeline` / `--mermaid-zenuml-message` for ZenUML; 15 `em*` series variables (5 box types: ui / processor / readmodel / command / event, plus relation / swimlane / arrowhead) for Event Modeling

### Changed

- `vite.config.ts` `chunkSizeWarningLimit` raised from 600 to 6500: the ZenUML plugin's `@zenuml/core@^3.47.0` dependency is large, expanding the mermaid chunk from ~1MB to ~6MB; this only silences the build warning — the actual artifact size is unchanged
- `UNSUPPORTED_DIAGRAM_TYPES` cleared: removed `zenuml` and `eventmodeling` entries; both diagram types are now supported
- `MarkdownSyntaxExample.md`: sections 6.15 (ZenUML) and 6.23 (Event Modeling) notes updated from "not supported" to "supported"

### Fixed

- ZenUML message lines invisible after theme adaptation: the original `.fragment-border` CSS is `fill: none` (transparent), but the theme adaptation erroneously changed it to an opaque background color, which occluded the message lines. Restored `fill: none` while keeping the `stroke` theme adaptation

## [0.3.5] - 2026-06-06

### Added

- Latest version badge next to the version number in the About page: AboutPage now automatically invokes `forceCheckUpdate` on mount. When a new version is detected, a green `↑ v{latestVersion}` badge appears to the right of the `↻` button; clicking it opens the MSI installer download URL for the latest release
- Added `action` field to `ToastMessage`: Toasts can now carry a clickable button (e.g., "Download") that calls `openUrl` to open an external link
- Update check result now includes `download_url`: Rust `fetch_github_latest` / `fetch_gitee_latest` prefer the `.msi` asset's `browser_download_url` from the release's `assets` array, falling back to the release page's `html_url` if not found

### Fixed

- No visible feedback after clicking `↻` in the About page: explicitly setting the `latestAvailable` state on update detection makes the right-side badge appear immediately; the toast message can also carry a "Download" action button

## [0.3.4] - 2026-06-06

### Fixed

- Remote images failed to render: Added `fetch_remote_image_as_data_url` backend command that proxies remote image downloads through the Rust reqwest client, converting them to base64 data URLs to bypass Tauri WebView's CORS, hotlink protection, and network restrictions; the `ContextMenuImage` component now routes `http`-prefixed image srcs through the backend proxy, with fallback to direct WebView loading on backend failure

## [0.3.3] - 2026-06-04

### Added

- Manual update check button next to version number in About page: clicking the `↻` button immediately triggers the `check_update` backend command, bypassing the 24-hour cache limit. This resolves the issue where clients miss new version prompts because the cache window prevents re-checking
- New `forceCheckUpdate` utility function: exported from the `UpdateChecker` module, can be reused by any component to trigger a one-time forced update check

### Fixed

- Toast notifications not visible: removed `opacity: 0` / `transform: translateX(20px)` from the `ToastItem` inline style that was overriding the animation's terminal state, allowing the `toast-enter` keyframe's `forwards` mode to function correctly
- Toast occluded by About page overlay: Toast container z-index raised from `z-50` to `z-[400]` to ensure it covers the `AboutPage` background overlay (z-100) and QR code modal (z-300)

## [0.3.2] - 2026-06-04

### Fixed

- Welcome page recent files single-item close failure: Added `delete_recent_file` backend command, single-item close now synchronously deletes the database record, no longer reappears after refresh

## [0.3.1] - 2026-06-01

### Added

- F12 easter egg restored: Re-enabled F12 keyboard shortcut to open the easter egg page

### Fixed

- Obsidian Callout icon not displaying: Fixed Admonition callout icon rendering failure caused by escaped syntax `\[!NOTE]` in the example document
- Obsidian Callout escape compatibility: Added support for escaped `\[!TYPE]` syntax in detection regex
- Reader code block font not scaling: Removed `text-[13px]` hardcoded font size on `<pre>` element, changed to `0.9em` relative unit so code block font scales with reading settings

### Changed

- PDF export menu optimization: Marked grayscale mode as "recommended" and moved it after the styled mode

### Added (Chinese description for reference)

- PDF 导出独立管线：从复用阅读组件改为从 Markdown 原文直接生成完整 HTML，不再依赖虚拟滚动/IntersectionObserver/懒加载等阅读场景逻辑
- PlantUML 导出渲染：新增 `renderPlantUmlForExport` 函数，复用组件内串行队列渲染 SVG

### Fixed (Chinese description for reference)

- PDF 导出图表不渲染：彻底解决 Mermaid 和 PlantUML 图表在 PDF 导出中不显示的问题
- PDF 多文档导出错误：从 `useFileStore.getState().currentContent` 获取当前文档内容
- PDF 导出性能优化：渲染 HTML 与弹出保存位置对话框并行进行
- 内联 Markdown 解析：图片正则先于链接正则执行
- 内联 Markdown 转义：`renderInlineMarkdown` 先匹配正则再 HTML 转义

## [0.3.0] - 2026-05-31

### Added

- PlantUML chart support: Added `@plantuml/core` rendering library, supporting 16+ diagram types (Sequence, Class, Activity, Component, State, Object, Use Case, Deployment, Timing, Network, ER, Mindmap, WBS Work Breakdown Structure, JSON/YAML visualization)
- PlantUML context menu: Support SVG preview and edit chart functionality
- PlantUML serial rendering queue: Solved concurrent rendering conflicts caused by `@plantuml/core` global variables
- Word export feature: Support exporting Markdown documents to `.docx` format
- PDF export optimization: Refactored export logic, using HTML intermediate + WebView2 PrintToPdf API instead of `window.print()`, supporting styled/grayscale dual modes, pagination and color preservation
- Auto update checker: Added `UpdateChecker` component for checking application updates

### Fixed

- PlantUML dark theme adaptation: Injected theme styles into SVG internals via `injectThemeStyles()` function, solving the problem that external CSS cannot override inline styles
- PlantUML timing/network/gantt/wireframe rendering failure: Confirmed supported diagram types by `@plantuml/core`, replaced unsupported diagrams with alternatives (WBS diagram, use case diagram)
- PlantUML concurrent rendering issue: Implemented serial rendering queue to ensure only one rendering task is processed at a time
- PlantUML `viz-global.js` loading failure: Loaded UMD module by dynamically creating `<script>` tags
- Word export failure: Fixed compatibility issues in `exportDocx.ts`
- Missing i18n translation keys: Added `common.preview`, `common.edit`, `common.cancel`, `common.save`, `quickEdit.unsavedWarning`, `quickEdit.unsaved`, `quickEdit.synced`, `reader.preview` translations

### Changed

- Markdown parsing logic: `parseMarkdownBlocks()` added PlantUML code block recognition (`plantuml`/`puml`)
- Export module refactored: `export.ts` refactored for unified processing flow
- i18n internationalization: Updated Chinese and English language files

### Optimized

- Status bar optimization: Display current editing status
- Reading experience optimization: Enhanced MarkdownBlockView component

## [0.2.2] - 2026-05-29

### Optimized

## [0.2.1] - 2026-05-29

### Fixed

- YAML Frontmatter parsing: Removed dependency on `gray-matter` library which is unavailable in browser environment (relies on Node.js Buffer), replaced with manual parsing solution
- YAML Frontmatter rendering: Fixed issue displaying raw content when parsing fails
- Table of contents generation: Added frontmatter area skip logic to prevent frontmatter fields from being incorrectly recognized as headings

## [0.2.0] - 2026-05-29

### Added

- Obsidian Callout: Support 13 built-in types (note/abstract/info/todo/tip/success/question/warning/failure/danger/bug/example/quote) with alias mapping, custom titles, collapsible (+/-), nested rendering
- Obsidian Wikilink: Support `[[note]]`, `[[note|text]]`, `[[note#heading]]`, `[[note#^blockId]]`, `[[#heading]]` format parsing and rendering
- Obsidian Embed: Support `![[file]]` embedded references, auto-detect image/PDF/audio/video/note types by extension, display fallback on image load failure
- Obsidian highlight syntax: `==text==` rendered as `<mark>` tags
- Obsidian comment syntax: `%%text%%` automatically hidden during rendering
- Obsidian block ID: `^block-id` rendered as invisible anchor
- Obsidian Frontmatter: YAML frontmatter (`---` wrapped) recognized as separate block and formatted rendering
- Obsidian on-demand loading: `useObsidianModule` hook activates component overrides only when Obsidian syntax is detected, zero overhead for plain Markdown files
- Code block protection: Preprocessing function automatically protects fenced code and inline code content from being mistakenly replaced
- 14 theme adaptations: Each theme added 13 `--obsidian-callout-*` CSS variables, Callout colors follow theme switching

### Changed

- Removed old Admonition system (9 types, inline detection logic), completely replaced by Obsidian Callout module
- `MarkdownBlockType` added `frontmatter` type
- Both parsing logic sets in `parseMarkdownBlocks()` support frontmatter block recognition

## [0.1.1] - 2026-05-22

### Fixed

- File association open failure: `tauri://file-open` event not triggered during Windows cold start, added command-line argument parsing as fallback
- Welcome page recent files not displayed: Race condition between `init_database` and `get_recent_files`, added `dbReady` state synchronization

### Changed

- README.md added "Build from Source" and "Download" sections, improved open-source documentation

## [0.1.0] - 2026-05-16

### Added

- Markdown rendering: GFM, math formulas (KaTeX), code highlighting, Mermaid charts, task lists
- Reading experience: Virtual scrolling, progress tracking, 14 themes
- Workspace management: Multiple tabs, file tree
- Export feature: HTML, DOCX, PDF
- Floating table of contents (TOC): Auto-generated chapter navigation
- Focus mode: Immersive reading
- Context menu: Copy, edit, export, image/link/code block specific operations
- Quick edit: Double-click paragraph to edit
- File association: Support `.md` and `.markdown` files
- Global shortcuts: Window management, tab navigation, reading control
