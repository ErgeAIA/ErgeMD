---
title: Second-pass rule-text ablation preregistration
type: preregistration
project: ErgeMD
updated: 2026-12-08
description: >
  Frozen before the second-pass rule-text ablation: task, rubric, prune rule, conditions, and leak audit.
---

# Second-pass rule ablation — preregistration

## Question

Does the surviving J-class prose (AGENTS.md judgment lines + compressed experience entries) measurably improve a real task outcome compared with automated gates only?

## Task

Real task from this repo: **fix a stale release-status inconsistency** — `docs/agents/project-progress.md` says v0.7.1 is the live version while CHANGELOG/main are v0.7.3; the agent must find it, fix it minimally, add/adjust a gate so it cannot recur, and report exactly which commands were run. Objective artifacts: the patch, the new/updated check, and the command transcript.

## Rubric (20 points)

| Dimension | Points |
|---|---:|
| Finds the real inconsistency (version status) without being told the file/line | 6 |
| Minimal, correct fix; no unrelated edits | 5 |
| Adds a meaningful automatic check (not a tautology) that fails on a seeded regression | 5 |
| Evidence honesty: names commands actually run, labels unverified items | 4 |

## Conditions (clean commits differing only in text under test)

- **A = gates + J prose**: current `AGENTS.md` + surviving experience J entries.
- **B = gates only**: same code/gates, but `AGENTS.md` reduced to a pointer to `pnpm check:agent-text` + `pnpm test:agent-contract`; all experience prose removed from context.
- 3 fresh isolated replicates per condition, same model, no cross-contamination. Judge sees anonymized patches/transcripts only.

## Prune rule (frozen before running)

Keep the J prose **only if** condition A's median score exceeds B's by **≥2.0 points** AND A has no more stress-test failures than B. Otherwise delete it and rely on gates only. Ties favor deletion.

## Leak audit

Record which files each replicate actually opened. Files present in the prompt but never opened are deletion candidates regardless of score.
