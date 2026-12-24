# [TASK-297-02] Add non-fetchAll provider.error integration tests for all 6 chart components

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Cleanup`
- **Parent Task**: `TASK-297`
- **Related Tasks**: TASK-241
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T23:14:36.913Z

---

## 1. Objective

`ChartsProviderIntegration.spec.ts` currently only tests `fetchAll()` rejection. Non-`fetchAll` `provider.error` propagation is covered at the composable level in `useChartData`, not yet at the chart component integration level.

---

## 2. Scope & Requirements

- `packages/katlux-block-charts/tests/integration/ChartsProviderIntegration.spec.ts` — add integration test coverage for non-`fetchAll` `provider.error` propagation and recovery across all 6 chart components

---

## 3. Acceptance Criteria

- [ ] `ChartsProviderIntegration.spec.ts` tests non-`fetchAll` `provider.error` propagation (alert UI, `@error` emit, hidden canvas) and recovery across all 6 chart components
- [ ] `npm run ai:test` and `npm run ai:check` pass
