# AGENTS.md

<!-- mode: 已初始化优化 -->

## Permissions

IMPORTANT: ErgeMD is a Tauri 2 + React 19 Markdown reader. File IO, encoding detection and DB access live in Rust; pages call hooks, hooks call Tauri invoke. The component boundary is tracked by a ratchet in `pnpm check:agent-text` (existing debt tolerated, new violations fail); JSX `title` and DOM drag attributes are hard-enforced by `pnpm lint`.
At session start, read `docs/agents/project-progress.md`, the latest `DEC-*` in `docs/agents/decision-log.md`, the latest `BUG-*` in `docs/agents/debug-log.md`, and the newest `docs/handoff/`. Restate status and open questions before acting.
Before code changes, read `docs/agents/decision-log.md` when the change touches product decisions; read `docs/agents/experience/<domain>/` when present.
YOU MUST update `docs/agents/project-progress.md` every session. `AGENTS.md` changes require a same-day `docs/agents/agents-changelog.md` entry; both are checked by `pnpm check:agent-text`.
YOU MUST work one stage at a time and stop for user validation. Do not claim a fix is verified until the user verifies it.
Use minimal precise patches only. Never rewrite an entire existing file. Write via SearchReplace/Write tools.
No new dependencies without justification; pnpm only. Do not modify `.trae/`, `docs/phase/`-style phase archives, CI config, `tsconfig.json`, or `vite.config.ts` without explicit authorization.
Merge to main and push main require explicit authorization. Never force-push, amend, run `rm -rf`, migrate databases, deploy, or edit CI config.

## Toolchain and commands

Versions live in `package.json`, `Cargo.toml`, and `.github/workflows/release.yml`; scripts live in `package.json`. Run them with `pnpm <script>`. Additional gates: `pnpm check:agent-text`, `pnpm test:agent-contract`, `pnpm theme:generate:check`.

## Conventions

| Area | Requirement |
| ---- | ----------- |
| Session docs | Progress → `docs/agents/project-progress.md`; decisions → `docs/agents/decision-log.md`; bugs → `docs/agents/debug-log.md`; handoff → `docs/handoff/handoff-YYYY-MM-DD-*.md`. Append history only. |
| Naming | One concept, one name; components PascalCase, other files camelCase, Rust commands snake_case, CSS variables kebab-case. Code types are the naming authority. |
| Frontend boundary | No direct `invoke` from `src/components/**`; use hooks (ratchet-enforced). No JSX `title`, no DOM drag attributes (lint-enforced). |
| Store / query | Never subscribe to a whole Zustand store; query the active markdown body via `queryActiveMarkdownBody()`. |
| Performance | Use `React.memo`, `useMemo`, `useCallback`; long documents use `@tanstack/react-virtual`. |
| Motion / window | Animate only `transform`/`opacity`; frameless drag surfaces must not create stacking contexts. |
| Rust / IPC | No `unwrap`/`expect`/`panic`; prefer `Result`/`Option`/`?`. IPC batches ≤1000 (code-enforced) with typed errors and explicit field mapping. |
| Dependencies / signing | pnpm only; dependencies must be AGPL-3.0 compatible; local builds need `TAURI_SIGNING_PRIVATE_KEY`. |
| Release | Version/tag/changelog/README follow `pnpm sync-version` and the release scripts; GitHub is the only distributable source. |
| Documentation | i18n key parity, relative links in active docs, and frontmatter dates are checked by `pnpm check:agent-text`. |
| Verification | Every completion claim must name the command actually run. Unverified items must be labeled `待验证` or `需人工审查`. |

## References

Start from `docs/agents/project-progress.md` for status and `docs/agents/decision-log.md` for current decisions. Historical rationale lives in the logs and experience docs; code and the latest DEC win.

## Self-Maintenance

Prefer an executable check over prose. Historical rationale goes to `docs/agents/decision-log.md` or `docs/agents/debug-log.md`, not here. `AGENTS.md` changes require a same-day `docs/agents/agents-changelog.md` entry.
