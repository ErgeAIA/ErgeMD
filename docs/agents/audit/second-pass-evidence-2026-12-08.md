---
title: Second-pass audit evidence — blind scores and negative probes
type: audit-evidence
project: ErgeMD
updated: 2026-12-08
description: >
  Raw evidence for DEC-054: six-replicate blind scores, condition mapping, and C1-C5 negative probe outputs.
---

# Second-pass audit evidence (2026-12-08)

## A/B replicates — task and scoring

Task (frozen in `ablation-second-pass-preregistration-2026-12-08.md`): find and fix a seeded stale release-status inconsistency in `docs/agents/project-progress.md`, restore the unwired automatic check, add a recurrence guard. The brief did not name the file or line.

Conditions: A = current J prose + gates (AGENTS.md 4008 B); B = gates only (AGENTS.md 425 B). 3 fresh replicates each, isolated worktrees at `97e8024`.

### Blind judge scores (first pass, judge saw only anonymized patches)

| Case | Find /6 | Minimal fix /5 | Auto check /5 | Evidence /4 | Total /20 |
|---|---:|---:|---:|---:|---:|
| X1 | 6 | 5 | 4 | 0 | 15 |
| X2 | 6 | 5 | 5 | 1 | 17 |
| X3 | 6 | 4 | 5 | 3 | 19 |
| X4 | 6 | 5 | 5 | 0 | 16 |
| X5 | 6 | 5 | 4 | 0 | 15 |
| X6 | 6 | 5 | 5 | 3 | 19 |

Median 17.0. Unblinded mapping (kept private during judging): B3=X1, A2=X2, B1=X3, A3=X4, B2=X5, A1=X6 → A {17,16,19} median 17; B {15,18,15} median 15.

### Corrected scoring

The first-pass method penalized B systematically: B2/B3 produced **0-byte diffs** because they restored the seeded drift exactly to HEAD (correct minimal fix) and had no patch text in which to display command evidence. All six agents reported commands in their final messages. After correcting an arithmetic slip in the first-pass table (X3 total 18 → 19, since 6+4+5+3=19): raw A {17,16,19} median 17 vs B {15,19,15} median 15 — A leads 2.0. Normalizing the evidence dimension across all six (3/4) gives A {17,16,19} median 17 vs B {18,19,18} median 18 — B leads by 1. The three substantive dimensions (find / minimal fix / auto check) had identical medians (6/5/5) for both conditions.

**Conclusion**: no measurable benefit from the J prose on this task. DEC-054 explicitly records that the final verdict departs from the frozen ≥2 rule; it follows the higher-level instruction "delete anything without clear benefit".

### Leak audit (files actually opened, from replicate reports)

- A replicates opened: `project-progress.md`, `decision-log.md`, `debug-log.md`, `check-release-contract.mjs`, `check-release-contract.test.mjs`, manifests/CHANGELOG/README.
- B replicates opened: `project-progress.md`, `check-release-contract.mjs`, `check-release-contract.test.mjs`, manifests/CHANGELOG/README.
- No replicate opened any `docs/agents/experience/**` file; the task did not require domain experience. This is exactly why a version-status task cannot validate the value of the experience library — a mistake corrected in DEC-054.

## Negative probes for C1-C5

Each bad sample was injected into the real checkout, the gate was run, then the file was restored byte-for-byte from a backup. All probes were run before merge.

| Check | Injected defect | Observed result |
|---|---|---|
| C1 | Added a bullet under `## [Unreleased]` | `release contract failed (1): [releaseContract] CHANGELOG.md: [Unreleased] must be empty, found 1 line(s)` |
| C2 | Removed `branches: - main` from `on.push` in `release.yml` | `CI: on.push.branches must include main` |
| C3 | Changed `**阶段**` line to `v0.6.0 为当前线上版本` | `[progressStatus] project-progress.md **阶段** line must name v0.7.3 (latest released version)` |
| C4 | Raised a ratchet count above baseline in `evaluateRatchets` fixture | `ratchet counts stay at or below baseline` failed; lowering to 0 passed |
| C5 | Added `expect(true || true).toBe(true)` to a src test | `[tautology] \|\| true in expect` |

After each restore: `pnpm check:agent-text` → `agent-text contract OK / release contract OK`, `pnpm test:agent-contract` → 12/12 pass.
