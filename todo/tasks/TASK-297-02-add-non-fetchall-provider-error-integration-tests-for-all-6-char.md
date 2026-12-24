# [TASK-297-02] Add non-fetchAll provider.error integration tests for all 6 chart components

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Cleanup`
- **Parent Task**: `TASK-297`
- **Related Tasks**: TASK-241
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T23:14:36.913Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T22:42:21.390Z

---

## 1. Objective

`ChartsProviderIntegration.spec.ts` currently only tests `fetchAll()` rejection. Non-`fetchAll` `provider.error` propagation is covered at the composable level in `useChartData`, not yet at the chart component integration level.

---

## 2. Scope & Requirements

- `packages/katlux-block-charts/tests/integration/ChartsProviderIntegration.spec.ts` — add integration test coverage for non-`fetchAll` `provider.error` propagation and recovery across all 6 chart components

---

## 3. Notes

Added non-fetchAll provider.error propagation (alert UI, @error emit, hidden canvas, hover suppression) and Retry/refresh() recovery integration tests across all 6 chart components in packages/katlux-block-charts/tests/integration/ChartsProviderIntegration.spec.ts. Verified targeted spec (30/30 passed), full npm run ai:test (525 files / 3856 tests passed), and npm run ai:check (13 targets, 0 errors). No production code or API changes, so docs/MCP/skills sync is not needed.

---

## 4. Acceptance Criteria

- [x] `ChartsProviderIntegration.spec.ts` tests non-`fetchAll` `provider.error` propagation (alert UI, `@error` emit, hidden canvas) and recovery across all 6 chart components
- [x] `npm run ai:test` and `npm run ai:check` pass
