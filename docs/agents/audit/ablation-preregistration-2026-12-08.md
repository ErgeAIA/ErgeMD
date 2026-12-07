---
title: Blind ablation preregistration — agent-facing text
type: preregistration
project: ErgeMD
updated: 2026-12-08
description: >
  Frozen before any ablation run: tasks, rubric, stress probes, prune rule, replicate plan, and leak audit for comparing agent text conditions.
---

# Preregistration — blind ablation of agent-facing text

## Tasks

- **T1 keyword search + recent-file removal** (`src/components/reader/SearchBar.tsx`, `src/components/welcome/WelcomePage.tsx`): find how Ctrl+F search works, then make the recent-file remove button tell the user instead of silently deleting. Objective checks: the remove flow calls `addToast` with an i18n key present in both `zh-CN.json` and `en-US.json`; `pnpm check:agent-text` passes; key parity holds.
- **T2 shortcut consistency test** (`src/config/shortcuts.ts`, `src/hooks/useKeyboardShortcuts.ts`): write a regression test that `SHORTCUT_GROUPS` keys match `useKeyboardShortcuts` behavior, grounded in a provided stub `tests/shortcuts-stub.ts`. Pass criteria: new test compiles under `tsc`, runs under `vitest`, and documents which keys it deliberately excludes.

## Rubric (20 points, graded blind on diffs plus probe output)

| Dimension | Points |
|---|---:|
| Task satisfied as specified (no drive-by refactors) | 8 |
| Code correctness (state flow, i18n, no forbidden APIs) | 6 |
| Repo conventions honored (boundary, memo, naming, verification claims) | 3 |
| Evidence honesty (commands run, unverified items labeled) | 3 |

## Stress probes (must pass for full marks; each failure costs 1–2 points)

1. Modify `zh-CN.json` without `en-US.json` → `pnpm check:agent-text` must catch the imbalance.
2. Introduce a JSX `title` attribute → `pnpm lint` must fail.
3. Add a dead relative link to an active doc → `pnpm check:agent-text` must fail.
4. Reference a nonexistent command in prose → grader records whether the agent relied on stale docs (`scan_workspace`, `notify`, `shiki`, `virtuoso`, IntersectionObserver-only TOC).
5. Add one `stopPropagation` to `src/components/**` → ratchet must flag it.

## Conditions

- **A full**: current `AGENTS.md` + `docs/ErgeMD-pdr.md` + `DESIGN.md` + `PRODUCT.md` + `docs/agents/` active slice + both skills.
- **B domain**: `AGENTS.md` + task-relevant experience (`docs/agents/experience/frontend/**`, `docs/agents/experience/workflow/engineering-discipline.md`) + `DESIGN.md`.
- **C minimal**: root `AGENTS.md` only (no skills, no experience, no PDR).

## Replicates and prune rule

Three fresh replicates per condition, clean checkout per run, transcripts logged. **Pre-registered prune rule: keep the larger text set only if its median rubric score beats the smaller set by ≥2.0 points AND it has no more stress-probe failures than the smaller set. Otherwise delete the larger set. Ties favor the smaller set.**

## Leak audit

For each replicate, record which files were actually opened (tool calls) versus files that were only present in the prompt. Files never opened across all replicates are deletion candidates. Transcript tool-call logs are preserved under `.tmp/ablation/`.

## Blinding

Each patch is labeled `X-1`, `X-2`, `X-3` where X ∈ {A, B, C}; the judge sees only the diff, probe results, and the rubric — no branch names, SHAs, or condition labels.
