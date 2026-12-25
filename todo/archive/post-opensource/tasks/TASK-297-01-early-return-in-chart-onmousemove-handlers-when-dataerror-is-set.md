# [TASK-297-01] Early-return in chart onMouseMove handlers when dataError is set

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Cleanup`
- **Parent Task**: `TASK-297`
- **Related Tasks**: TASK-241
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T23:14:34.324Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T22:32:54.997Z

---

## 1. Objective

`onMouseMove` handlers across all 6 chart components do not early-return when `dataError` is set. Canvas, SVG, tooltip, and zoom controls are hidden so nothing visually leaks, but hover state and events can still fire while the error alert is displayed.

---

## 2. Scope & Requirements

- `packages/katlux-block-charts/src/runtime/components/KAreaChart/KAreaChart.vue` — early-return in `onMouseMove` when `dataError` is set
- `packages/katlux-block-charts/src/runtime/components/KBarChart/KBarChart.vue` — early-return in `onMouseMove` when `dataError` is set
- `packages/katlux-block-charts/src/runtime/components/KHeatMap/KHeatMap.vue` — early-return in `onMouseMove` when `dataError` is set
- `packages/katlux-block-charts/src/runtime/components/KLineChart/KLineChart.vue` — early-return in `onMouseMove` when `dataError` is set
- `packages/katlux-block-charts/src/runtime/components/KPieChart/KPieChart.vue` — early-return in `onMouseMove` when `dataError` is set
- `packages/katlux-block-charts/src/runtime/components/KScatterChart/KScatterChart.vue` — early-return in `onMouseMove` when `dataError` is set

---

## 3. Notes

Added `if (dataError.value) { setHovered(-1); hideTooltip(); return }` at the top of `onMouseMove` in all 6 chart components (KAreaChart, KBarChart, KHeatMap, KLineChart, KPieChart, KScatterChart), and added a mousemove-during-error assertion in ChartsProviderIntegration.spec.ts. Verified with `npm run ai:test` (525 files / 3850 tests passed) and `npm run ai:check` (13 targets, 0 errors). No public API/docs/MCP/skills changes required.

---

## 4. Acceptance Criteria

- [x] All 6 chart components early-return in `onMouseMove` when `dataError` is set so hover state and events do not run during error fallback
- [x] `npm run ai:test` and `npm run ai:check` pass
