# [TASK-248] Enforce coverage thresholds in release preflight (publish.mjs)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: Release Pipeline (`scripts/publish/versioningAndPlans.mjs`, `tests/release/publish.test.ts`)
- **Type**: `Release`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T15:00:27.041Z
- **Updated**: 2026-12-18
- **Closed At**: 2026-12-18T14:18:38.962Z

---

## 1. Objective

`runPreflight()` in `scripts/publish/versioningAndPlans.mjs` (lines 296-310) runs `npm run build:packages`, `npm run typecheck:all`, `npm run lint`, and `npm run test`, but does not run `npm run test:coverage`. As a result, packages can be published to npm even when global or per-package Vitest coverage thresholds fail.

---

## 2. Scope & Requirements

- Update `scripts/publish/versioningAndPlans.mjs` (`runPreflight`) to run `npm run test:coverage` instead of `npm run test`.
- Update release preflight unit tests in `tests/release/publish.test.ts` to verify coverage execution and abort behavior on failure.

---

## 3. Acceptance Criteria

- [x] Update runPreflight() in scripts/publish/versioningAndPlans.mjs to execute `npm run test:coverage` instead of plain `npm run test` so Vitest coverage thresholds are enforced before release mutations
- [x] Update tests/release/publish.test.ts to assert that runPreflight() invokes `npm run test:coverage` and aborts publication when coverage fails
- [x] Run `npm run ai:check` and `npm run ai:test` with zero errors
