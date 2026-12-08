---
title: Agent-facing text audit — inventory and claim classification
type: audit
project: ErgeMD
updated: 2026-12-08
description: >
  Inventory of in-scope agent-facing prose, byte sizes, and claim-level classification into restates-code, mechanically-enforceable, and irreducible-judgment.
---

# Agent-facing text audit — 2026-12-08

## Scope

Included: `AGENTS.md`, `PRODUCT.md`, `DESIGN.md`, `docs/ErgeMD-pdr.md`, all `docs/agents/**/*.md`, all `docs/phase/**/*.md`, all `docs/superpowers/**/*.md`, `docs/theme-token-contract-design.md`, all `.trae/rules/*.md`, all `.trae/skills/**/SKILL.md`, all `.trae/specs/**/*.md`, `.claude/settings.local.json`, `.codebuddy/memory/*.md`.

Excluded: user-facing `README*.md`, `CHANGELOG*.md`, `LICENSE`, test fixtures under `docs/TestCase/`, generated theme CSS, source code comments. Rationale: the request targets unstructured text that conditions an agent, not product documentation or test corpora.

Classes: **R** = restates code/types or another active document (delete); **M** = mechanically enforceable (move to lint/compiler/typed API/test, then delete prose); **J** = irreducible judgment (keep only if concise).

## 1. Byte inventory

| File | Bytes | Lines | Nature |
|---|---:|---:|---|
| `AGENTS.md` | 9,463 | 111 | root contract |
| `PRODUCT.md` | 6,667 | 83 | current product judgment |
| `DESIGN.md` | 26,707 | 346 | current design contract |
| `docs/ErgeMD-pdr.md` | 45,636 | 974 | historical PDR |
| `docs/agents/agents-changelog.md` | 10,221 | 96 | contract ledger |
| `docs/agents/audit/audit-2026-10-17.md` | 13,703 | 148 | historical audit |
| `docs/agents/debug-log.md` | 96,447 | 738 | active + historical bug log |
| `docs/agents/decision-log.md` | 56,533 | 433 | active + historical decisions |
| `docs/agents/error-log-archive.md` | 141,753 | 2,932 | archive |
| `docs/agents/experience/README.md` | 4,956 | 68 | index |
| `docs/agents/experience/changelog.md` | 13,543 | 105 | ledger |
| `docs/agents/experience/frontend/README.md` | 1,482 | 23 | index |
| `docs/agents/experience/frontend/interaction.md` | 4,451 | 19 | experience |
| `docs/agents/experience/frontend/react-patterns.md` | 7,733 | 80 | experience |
| `docs/agents/experience/frontend/theme-tokens.md` | 10,056 | 64 | experience |
| `docs/agents/experience/markdown/README.md` | 477 | 13 | index |
| `docs/agents/experience/markdown/render-export.md` | 5,935 | 46 | experience |
| `docs/agents/experience/mermaid/README.md` | 901 | 16 | index |
| `docs/agents/experience/mermaid/theme-variables.md` | 20,642 | 155 | experience |
| `docs/agents/experience/tauri/README.md` | 518 | 13 | index |
| `docs/agents/experience/tauri/desktop-runtime.md` | 5,674 | 49 | experience |
| `docs/agents/experience/workflow/README.md` | 765 | 15 | index |
| `docs/agents/experience/workflow/engineering-discipline.md` | 10,873 | 82 | experience |
| `docs/agents/init-report.md` | 3,748 | 55 | historical execution record |
| `docs/agents/naming-consistency-guide.md` | 5,693 | 150 | stale dictionary |
| `docs/agents/project-overview.md` | 23,946 | 329 | index, partially stale |
| `docs/agents/project-progress.md` | 90,953 | 145 | active tail + historical流水 |
| `docs/agents/TECH-SPEC.md` | 13,509 | 337 | historical spec |
| `docs/phase/2026-04-01-ergemd-phase1-skeleton.md` | 33,474 | 1,306 | historical plan |
| `docs/phase/2026-04-01-ergemd-phase2-core-reading.md` | 43,242 | 1,638 | historical plan |
| `docs/phase/2026-04-01-ergemd-phase3-ui-polish-v2.md` | 71,894 | 2,361 | historical plan |
| `docs/phase/2026-04-01-ergemd-phase4-reading-features-v2.md` | 59,218 | 1,949 | historical plan |
| `docs/phase/2026-04-01-ergemd-phase5-theme-system-v2.md` | 35,528 | 1,432 | historical plan |
| `docs/phase/2026-04-01-ergemd-phase6-advanced-features-v2.md` | 53,947 | 1,910 | historical plan |
| `docs/superpowers/plans/2026-06-10-cross-platform-support.md` | 58,240 | 2,123 | historical plan |
| `docs/superpowers/plans/2026-10-18-theme-token-contract.md` | 28,615 | 754 | historical plan |
| `docs/theme-token-contract-design.md` | 16,769 | 174 | current contract |
| `.trae/rules/anti-hallucination.md` | 1,028 | 26 | rule |
| `.trae/rules/code-style.md` | 1,614 | 38 | rule |
| `.trae/rules/coding-practices.md` | 1,575 | 42 | rule |
| `.trae/rules/config-management.md` | 4,570 | 87 | rule, mostly non-applicable |
| `.trae/rules/context-sync.md` | 942 | 28 | rule |
| `.trae/rules/cross-language-constraints.md` | 3,093 | 63 | rule |
| `.trae/rules/dependency-management.md` | 4,913 | 91 | rule, broken globs |
| `.trae/rules/dev-code-standards.md` | 2,878 | 56 | rule |
| `.trae/rules/execution-audit.md` | 2,028 | 52 | rule |
| `.trae/rules/file-write-safety.md` | 4,366 | 93 | rule |
| `.trae/rules/git-commit-message.md` | 2,663 | 112 | rule |
| `.trae/rules/git-trae.md` | 1,005 | 36 | rule, BOM |
| `.trae/rules/markdown-formatting.md` | 1,397 | 44 | rule |
| `.trae/rules/performance.md` | 1,963 | 45 | rule |
| `.trae/rules/problem-solving.md` | 2,202 | 68 | rule |
| `.trae/rules/refactoring.md` | 1,491 | 42 | rule |
| `.trae/rules/reverse-questioning.md` | 1,988 | 48 | rule |
| `.trae/rules/rogue-killer.md` | 2,072 | 55 | rule |
| `.trae/rules/thinking.md` | 1,023 | 26 | rule |
| `.trae/rules/tool-safety.md` | 2,765 | 50 | rule |
| `.trae/rules/writing.md` | 2,964 | 65 | rule |
| `.trae/skills/git-workflow-manager/SKILL.md` | 2,434 | 94 | skill, partially wrong |
| `.trae/skills/web-design-guidelines/SKILL.md` | 1,270 | 39 | skill, network-dependent |
| `.trae/specs/current-project-spec.md` | 13,509 | 337 | stale spec |
| `.trae/specs/add-obsidian-compatibility/checklist.md` | 3,838 | 41 | historical checklist |
| `.trae/specs/add-obsidian-compatibility/spec.md` | 10,171 | 188 | historical spec |
| `.trae/specs/add-obsidian-compatibility/tasks.md` | 6,506 | 87 | historical tasks |
| `.claude/settings.local.json` | 2,879 | 27 | untracked tool allowlist |
| `.codebuddy/memory/2026-10-17.md` | 8,896 | 60 | duplicate memory |

**Total: 1,131,955 bytes / 66 files.** The six largest files account for 541,395 bytes (47.8%).

## 2. Classification counts

| Domain | Claims | R | M | J |
|---|---:|---:|---:|---:|
| Root rules, `.trae/rules`, skills, tool config | 382 | 35 | 143 | 204 |
| `docs/agents/**` | 125 | 50 | 14 | 61 |
| Product/design/spec/plan docs | 335 | 148 | 121 | 66 |
| **Total** | **842** | **233** | **278** | **331** |

At byte level, roughly **70–75% is R or historical**, **15–20% is mechanically enforceable**, and **5–10% is genuinely concise judgment**. The root `AGENTS.md` itself is 64 claims: 6 R, 41 M, 17 J.

## 3. Claim-level classification (condensed but exhaustive by line range)

### 3.1 `AGENTS.md` — 64 claims

| Lines | Claim | Class | Enforcement / disposition |
|---|---|---|---|
| 7 | Tauri 2 + React 19 stack | R | `package.json`, `src-tauri/Cargo.toml` |
| 7, 67 | IO/encoding/DB down in Rust; page → hooks → invoke | M | ESLint `no-restricted-imports` for `src/components/**`; 16 violation sites exist |
| 8 | Read agent trio + latest handoff at session start | J | keep one line |
| 9 | Restate status/open questions before acting | J | keep |
| 10 | Read PDR + decision-log before code | J | keep, but point to concise current slice |
| 11 | Update `project-progress.md` each session | M | frontmatter `updated` check |
| 12, 21, 58, 107 | AGENTS.md changes require changelog entry | M | diff-aware script |
| 13 | Read domain experience before code | J | keep |
| 14 | One stage at a time, stop for user validation | J | keep |
| 15, 103 | Read `.trae/rules` in Trae | R | stale/frozen duplicate source |
| 16, 87 | Never claim fixed without user verification | J | keep once |
| 17 | Minimal patches, no whole-file rewrite | J | keep once |
| 18, 77 | pnpm only; no other package manager | M | packageManager + lockfile check |
| 19 | Protected paths; no CI/tsconfig/vite changes | M | protected-path script; CI block honored manually |
| 20, 60 | Route changelog/README/narrative/流水 | J | keep compact |
| 25–33 | Toolchain table | R | derive from manifests |
| 37–47 | Command table | R | `package.json scripts` |
| 53–59 | Doc paths, BUG-NNN, handoff naming, frontmatter `updated`, experience layout | M | doc-contract script |
| 61 | Dual push origin + gitee | M | remote listing + push hook |
| 62 | Git authorization + permanent bans | M/J | hook for force/amend; authorization is J |
| 63 | >3 files / >100 lines → status + scope | M | change-size script |
| 64 | Conventional Commits | M | commitlint (dependency requires approval) |
| 65–66 | Naming conventions and dictionary | M | naming script; dictionary currently stale |
| 68 | No whole-store Zustand subscription | M | ESLint no-restricted-syntax; 0 current violations |
| 69 | React.memo / useMemo / useCallback | J | keep as judgment |
| 70 | Animate only transform/opacity | M | stylelint/script; 6 current violations |
| 71 | Long docs use `@tanstack/react-virtual` | M | dependency/import check |
| 72 | No DOM drag events; Tauri `onDragDropEvent` | M | ESLint JSX property ban; currently compliant |
| 73 | No stacking context in frameless window | M | scoped CSS lint; 3 current violations; conflicts with line 70 |
| 74 | No synthetic `stopPropagation` | M | ESLint rule; 54 current violations |
| 75 | Rust no unwrap/expect/panic; thin commands | M | clippy lints; 0 current violations |
| 76 | IPC ≤1000, paging, stable errors, explicit mapping | M | already enforced for 1000 (`mod.rs:149`); stable error struct violated |
| 78 | License compatibility | M | license allowlist script |
| 79 | Signing private key for local build | M | env precheck |
| 80 | Artifact naming | R | `scripts/rename-bundle.js` |
| 81–83 | Version/tag/release flow | M | `sync-version.js`; release order is J |
| 84 | Write tools only; generated-theme exception | M | tool policy + existing `theme:generate:check` |
| 85 | README check before commit | M | README version/TODO script |
| 86 | Read latest before edit; stop on ambiguous `old_str` | J | keep |
| 91–103 | References index | R | generate or reduce to 3 pointers |
| 108–111 | Self-maintenance | M/J | mixed; convert what can be scripted |

### 3.2 Rules and skills

| File | R/M/J | Key disposition |
|---|---|---|
| `anti-hallucination.md` | 0/0/10 | compress to 3 lines: no fabrication, label uncertainty, name missing context |
| `code-style.md` | 0/4/15 | naming to script; rest compress |
| `coding-practices.md` | 0/6/12 | empty-catch/any/floating-promise to ESLint; rest compress |
| `config-management.md` | 8/6/12 | largely web-backend config model that does not exist here; keep only secret/hardcoding checks |
| `context-sync.md` | 0/0/7 | duplicate of anti-hallucination + file-write-safety; merge |
| `cross-language-constraints.md` | 1/12/12 | IPC/Rust/TS items to clippy/ESLint; field-name table is stale (R) |
| `dependency-management.md` | 1/17/11 | 19 ecosystem globs contain U+200B and never trigger; keep pnpm/license/audit checks |
| `dev-code-standards.md` | 1/5/11 | scope/verification duplicate; protect CI/env paths by script |
| `execution-audit.md` | 0/0/10 | plan/conflict escalation is valuable J; keep 4 lines |
| `file-write-safety.md` | 0/12/13 | tool bans to hooks; encoding/change-size to scripts |
| `git-commit-message.md` | 0/8/5 | commitlint can absorb 8; actual-diff rule stays J |
| `git-trae.md` | 0/7/4 | BOM defect; branch-name/danger-command checks to hooks |
| `markdown-formatting.md` | 0/5/1 | markdownlint without new dependency is not possible; keep as script if needed |
| `performance.md` | 0/0/10 | keep as compact judgment; require measurement before claims |
| `problem-solving.md` | 0/0/9 | keep 4 lines; duplicate of global collaboration memory |
| `refactoring.md` | 0/2/9 | empty-catch to lint; rest compact |
| `reverse-questioning.md` | 0/0/9 | keep 3 lines; duplicate of execution-audit |
| `rogue-killer.md` | 0/3/10 | dead-code/secret/console checks to ESLint; rest duplicate |
| `thinking.md` | 0/0/7 | keep communication-style core only |
| `tool-safety.md` | 0/2/13 | destructive-command check to hook; rest compact |
| `writing.md` | 1/3/9 | video-script section irrelevant; markdown lint for command blocks |
| `git-workflow-manager/SKILL.md` | 4/4/3 | wrong: "squash merge" vs project `--no-ff`; `feature/` vs `feat/`; English examples vs Chinese descriptions |
| `web-design-guidelines/SKILL.md` | 3/0/2 | fetches external guidelines; duplicates local `DESIGN.md` + contrast gates |
| `.claude/settings.local.json` | 4/2/0 | untracked; allows npm/npx against pnpm-only rule; reduce to pnpm commands |
| `.codebuddy/memory/2026-10-17.md` | 6/0/0 | 100% duplicate of `docs/agents`; delete candidate |

### 3.3 `docs/agents/**` — 125 claim groups

| File/group | R/M/J | Key disposition |
|---|---|---|
| `project-progress.md:1–16` | 0/1/0 | frontmatter date check |
| `project-progress.md:18–23` | 3/0/0 | git/manifest state; R |
| `project-progress.md:24–118,130–145` | historical | move to git/CHANGELOG/archive; keep only `L28` pending acceptance |
| `project-progress.md:120–128` | 0/0/1 | active unresolved table; keep |
| `decision-log.md:21–92,312–433` | 3/1/16 | active decisions; keep concise |
| `decision-log.md:96–101` | 1/0/0 | DEC-001 stale vs current AGENTS Git authorization |
| `decision-log.md:105–310` | historical | DEC-002~030 superseded/restated; archive |
| `debug-log.md:24–486` | historical | BUG-001~058 duplicated in error-log-archive and experience |
| `debug-log.md:488–738` | 1/1/18 | active bugs; compress BUG-077 narrative to final ruling + pointers |
| `error-log-archive.md` entire | historical | move out of agent context |
| `agents-changelog.md:13–96` | ledger | keep file, not context |
| `init-report.md` entire | historical | archive |
| `project-overview.md:6–254` | 7/1/0 | generated index; contains dead links `ConfigLevelSelector.tsx`, `generateExportHtml.ts` |
| `project-overview.md:256–302` | 2/0/0 | stale "Gitee manual release" contradicts DEC-040 |
| `naming-consistency-guide.md:16–54` | 4/1/0 | dictionary drifted (`scan_workspace` deleted, `ThemeMode` incomplete) |
| `TECH-SPEC.md` entire | 12/0/1 | historical 2026-05 spec; 8+ stack conflicts; archive |
| `audit/audit-2026-10-17.md` entire | historical | all findings closed |
| `experience/**` | 12/7/24 | keep non-duplicate judgment; R pointers and index tables can be deleted |

### 3.4 Product/design/spec/plan docs — 335 claim groups

| File | R/M/J | Key disposition |
|---|---|---|
| `PRODUCT.md` | 5/9/21 | keep user/principle judgments; fix `Platform: web`; convert i18n parity and license notice to tests |
| `DESIGN.md` | 22/24/27 | frontmatter color values duplicate generated themes; keep named rules, generate values |
| `docs/ErgeMD-pdr.md` | 46/27/9 | historical; 15 concrete contradictions with code (see §4) |
| `docs/theme-token-contract-design.md` | 9/21/20 | keep D1–D7 decisions and manual-check boundary; delete "left to builder" section now resolved |
| `docs/superpowers/plans/2026-06-10-cross-platform-support.md` | 24/22/4 | historical plan; keep only future optional route |
| `docs/superpowers/plans/2026-10-18-theme-token-contract.md` | 12/17/5 | completed plan; entire implementation recipe is R |
| `docs/phase/*.md` (6 files) | 100+/40+/14 | all completed historical plans; key conflicts with current code listed below |
| `.trae/specs/current-project-spec.md` | 21/13/6 | stale "highest constraint"; 30 contradictions; must be demoted or deleted |
| `.trae/specs/add-obsidian-compatibility/*` | 4/19/4 | historical; checklist claims files that do not exist |

## 4. Highest-risk stale claims (code is authority)

| Stale claim | Where | Reality |
|---|---|---|
| `react-virtuoso` | PDR, current-project-spec, phase2 | `@tanstack/react-virtual` |
| `shiki` / `rehype-pretty-code` | PDR, current-project-spec, phase2/5 | `highlight.js` |
| `tauri-plugin-sql`; "ban sqlx" | PDR, current-project-spec | `sqlx 0.8.6` |
| `notify` crate + `file-changed` event | PDR, spec, phase4 | `get_file_mtime` polling; only `file-opened` event |
| `remark-mermaid` | PDR, spec | direct `mermaid 12.2.0` |
| "IntersectionObserver only, never scroll" | PDR, spec, phase3 | scroll listeners in `FloatingTOC`, `ReadingArea`, `VirtualMarkdownView` |
| `chardetng` | spec, PDR | only `encoding_rs` BOM sniffing |
| `settings-changed` event | PDR, spec | absent |
| `React.lazy` route splitting | PDR, spec | absent |
| 4 themes + manual background/text color | PDR, spec, phase5 | 14 generated themes + system |
| `scan_workspace`, `resolve_image_path`, `pick_file`, `show_in_explorer`, `export_html`, `get_all_progress`, `flush_progress` | PDR command tables | not registered; actual commands differ |
| `WebviewWindow.print()` | PDR, phase6 | Windows-only `ICoreWebView2_18::PrintToPdf` |
| "squash and merge" | git-workflow-manager skill | project uses `--no-ff` |
| `feature/` branch prefix | git-workflow-manager skill | project uses `feat/` |
| "Gitee manual release" | `project-overview.md` | DEC-040 GitHub-only distributables |
| "Git commit needs authorization" | DEC-001 | current AGENTS.md relaxes commit/branch |

## 5. Mechanical defects found

- `.trae/rules/dependency-management.md:4`: 19 glob patterns contain U+200B zero-width space, so the rule never triggers.
- `.trae/rules/git-trae.md`: UTF-8 BOM; frontmatter parse risk.
- `.trae/rules/git-commit-message.md`: empty `description`, no activation condition.
- `AGENTS.md:70` and `AGENTS.md:73` contradict each other on `transform`.
- 54 synthetic `stopPropagation` call sites violate `AGENTS.md:74`.
- 16 component-level `invoke` sites violate the page→hooks→invoke boundary.
- 6 CSS animation sites violate `AGENTS.md:70`.

## 6. Pre-registered prune policy for the ablation

Will be frozen in a separate preregistration file before any ablation run. Preliminary rule: **drop the larger text set unless its median score beats the smaller set by ≥2.0 points on a 20-point rubric and it has no more stress-test failures across three replicates. Ties favor the smaller set.** The judge sees only anonymized patches and probe outputs.

- 2026-12-08 补记：§7 为消融前快照，其中「未删除/CI 待授权」已被 §8 裁决与用户授权（CI 已接线）取代；计数口径：ratchet 以本脚本的 regex 统计（54/11/8），与 §5 手工清点（16/6）口径不同。

## 7. Known blockers

- `.trae/rules/` and `docs/phase/` are read-only by project contract; no deletions there in this branch.
- `.github/workflows/` is forbidden to modify; new gates are exposed via `pnpm` scripts only and CI wiring is a handoff item.
- New dependencies require explicit approval; commitlint/stylelint/markdownlint proposals are not implemented.

## 8. Ablation results (blind, preregistered)

Conditions on identical clean worktrees at `2e6f893` (one replicate each; task + rubric in `ablation-preregistration-2026-12-08.md`):
- **A full** (all agent docs + `.trae` + skills, ~1.24 MB): X scores {20, 16, 16} → median 16.0
- **B domain** (AGENTS + DESIGN + frontend/workflow experience, ~50 KB): scores {17, 20, 19} → median 19.0
- **C minimal** (AGENTS only, 4 KB): scores {20, 16, 17} → median 17.0

Blind judge graded anonymized patches + probe JSON only. All nine replicates found the same genuine defect (Ctrl+Alt+O shadowed by the Ctrl+O branch) and all gates (lint, agent-text contract) stayed green; forbidden files untouched.

**Prune rule verdict**: A (largest) does not beat the smaller sets by ≥2 — median 16.0 vs 17.0/19.0 — and ties favor the smaller set. **A set deleted**: `.trae/` (rules+skills+specs), `docs/phase/`, `docs/superpowers/`, `docs/ErgeMD-pdr.md`, `PRODUCT.md`, `.codebuddy/memory`, `TECH-SPEC.md`, `naming-consistency-guide.md`, `project-overview.md`, `init-report.md`, `error-log-archive.md`, `audit-2026-10-17.md`. **B set kept** as the domain-slice precedent: AGENTS + DESIGN + `docs/agents/experience/frontend` + `workflow/engineering-discipline.md` + active logs (compressed). One replicate observation: C-1 produced the largest patch (15.8 KB) and took the longest wall-clock, consistent with extra text saving work, but it still tied C-median at 20/16/17.

Leak audit: judge confirmed no patch referenced commands absent from the codebase (`scan_workspace`, `notify`, `shiki`, `virtuoso`, IntersectionObserver-only TOC) — the stale-doc stress probe is clear.
