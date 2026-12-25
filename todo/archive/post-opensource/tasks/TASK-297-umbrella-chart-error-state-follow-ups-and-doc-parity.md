# [TASK-297] Umbrella: Chart error-state follow-ups and doc parity

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Cleanup`
- **Related Tasks**: TASK-241
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T23:14:22.307Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T22:51:54.093Z

---

## 1. Objective

Track minor non-blocking follow-up observations identified while verifying chart error-state handling across all 6 chart components (`KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`). Split into subtasks for runtime guards/tests and manifest/doc parity.

---

## 2. Scope & Requirements

- Subtask 1: Runtime `onMouseMove` error guards across all 6 chart components and non-`fetchAll` `provider.error` integration tests in `@katlux/block-charts`
- Subtask 2: Align `maxZoom` defaults for `KBarChart` (`8`) and `KScatterChart` (`20`) and harmonize the `Server Provider Full-Dataset & Opt-Out` callout across MCP manifests, showcase docs, and chart skill docs

---

## 3. Notes

Verified all 4 subtasks (TASK-297-01, TASK-297-02, TASK-297-03, TASK-297-04) are [x] CLOSED and checked implementation across commits 11c136c9, b236aff4, 4d7407e5, and 0add7b14:
- Criterion [0]: All 6 chart components (KAreaChart, KBarChart, KHeatMap, KLineChart, KPieChart, KScatterChart) early-return in onMouseMove when dataError is set (11c136c9), and ChartsProviderIntegration.spec.ts covers non-fetchAll provider.error propagation, pointer-move suppression, and Retry recovery across all 6 components (b236aff4).
- Criterion [1]: KBarChart (maxZoom = 8) and KScatterChart (maxZoom = 20) match across components.manifest.json (4d7407e5), showcase docs (bar.vue, scatter.vue), and skill docs (KBarChart.md, KScatterChart.md). Server Provider Full-Dataset & Opt-Out callout is present across all 6 chart skill docs (0add7b14).
Note: No tests were re-run during umbrella closeout since all code/doc changes were already committed and verified in the closed subtasks. The task is kept in todo/tasks/ (not archived) per user request.

---

## 4. Subtasks

- [x] **TASK-297-01**: Early-return in chart onMouseMove handlers when dataError is set (`[x] CLOSED`)
- [x] **TASK-297-02**: Add non-fetchAll provider.error integration tests for all 6 chart components (`[x] CLOSED`)
- [x] **TASK-297-03**: Align KBarChart and KScatterChart maxZoom defaults in manifests and docs (`[x] CLOSED`)
- [x] **TASK-297-04**: Add Server Provider Full-Dataset & Opt-Out callout to remaining 4 chart skill docs (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [x] Chart `onMouseMove` error-state guards and non-`fetchAll` `provider.error` integration tests are implemented and passing
- [x] `KBarChart` (`maxZoom = 8`) and `KScatterChart` (`maxZoom = 20`) defaults and the server provider full-dataset & opt-out callout are consistent across MCP manifests, showcase docs, and chart skill docs
