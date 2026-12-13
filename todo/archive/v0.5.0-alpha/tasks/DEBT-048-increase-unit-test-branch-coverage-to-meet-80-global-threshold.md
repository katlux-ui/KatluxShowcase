# [DEBT-048] Increase Unit Test Branch Coverage to Meet 80% Global Threshold

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/**`), `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/**`)
- **Type**: `Testing`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-25
- **Closed At**: 2026-11-25T14:23:02.961Z

---

## 1. Objective

`vitest.config.ts` enforces an 80% global minimum coverage threshold across `statements`, `branches`, `functions`, and `lines` for `packages/katlux-providers/services/**` and `packages/katlux-toolkit/src/runtime/**`. In CI (`npm run test:coverage`), branch coverage is currently 70.85% (12,080 / 17,049 branches — 9.15 percentage points below the 80% threshold), causing the coverage check to fail with exit code 1.

---

## 2. Scope & Requirements

- 1. **Audit Coverage Report**: Run `npm run test:coverage` locally to inspect per-file branch coverage and prioritize high-impact gaps in `packages/katlux-providers/services/**` and `packages/katlux-toolkit/src/runtime/**`.
- 2. **Expand `@katlux/providers` Unit Tests**: Add branch-level unit tests for uncovered error handling, fallback paths, and edge cases across DataProviders, CacheProviders, RequestProvider, and EncryptionProvider.
- 3. **Expand `@katlux/toolkit` Unit Tests**: Add branch-level unit tests for uncovered component states, composables, and runtime utilities.
- 4. **Verify Coverage Gate**: Re-run `npm run test:coverage` and confirm all four thresholds (`statements`, `branches`, `functions`, `lines`) pass >= 80%.

---

## 3. Notes

Observed on PR #213 (merge commit 2a7ea07d994beb8749670e631445e277a43cf2df): branch coverage was 70.85% (12,080 / 17,049) vs 80% required.

---

## 4. Acceptance Criteria

- [x] Run `npm run test:coverage` and identify the lowest-coverage files/modules in `packages/katlux-providers/services/**` and `packages/katlux-toolkit/src/runtime/**`.
- [x] Add targeted unit tests covering uncovered conditional branches, error paths, and edge cases in `@katlux/providers` (`packages/katlux-providers/services/**`).
- [x] Add targeted unit tests covering uncovered conditional branches, props/events, and composable edge cases in `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/**`).
- [x] Run `npm run test:coverage` and confirm global branch coverage reaches >= 80% (alongside statements, functions, and lines >= 80%) with exit code 0.
