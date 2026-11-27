# [TASK-158] Fix charts freezing on streaming chunks due to in-place array mutation

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:50:48.880Z
- **Updated**: 2026-11-27
- **Closed At**: 2026-11-27T03:31:31.035Z

---

## 1. Objective

Charts freeze when receiving streaming chunks: new rows are appended in-place to the same array, while the chart side uses a `shallowRef` that only tracks array identity. Because the array reference stays identical across 5 → 20 rows, no reactive update is triggered in the chart.

---

## 2. Scope & Requirements

- `CAPIFlatClientDataProvider.ts:187-194`
- `block-charts/composables/useChartData.ts:113, 120`

---

## 3. Acceptance Criteria

- [x] Ensure streaming chunk appends produce a new array reference (or trigger the shallowRef / reactive update properly) so charts re-render as new chunks arrive.
- [x] Add a regression test verifying chart data updates reactively across multiple streaming chunks.
