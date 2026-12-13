# [TASK-241] Surface useChartData error state across all 6 chart components

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Parent Task**: `TASK-250` (This task is a subtask of TASK-250.)
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:34:14.166Z
- **Updated**: 2026-12-13

---

## 1. Objective

`useChartData` exposes `loading` and `error` refs instead of swallowing fetch failures, and all 6 chart components wire `loading` into `<KLoader :loading="isLoading" overlay />`. However, all 6 chart components (`KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`) only destructure `{ items, loading: dataLoading } = useChartData(dataRef)` and completely ignore the `error` ref, so users still see a silent blank chart when `fetchAll()` or the backing provider fails.

---

## 2. Scope & Requirements

- `packages/katlux-block-charts/src/runtime/components/{KAreaChart,KBarChart,KHeatMap,KLineChart,KPieChart,KScatterChart}/*.vue` — destructure `error` (and `reload`) from `useChartData`, emit error changes and/or render an `#error` slot fallback state when `error` is non-null
- `packages/katlux-block-charts/tests/**` — add unit tests covering error rendering/emission and recovery on reload
- Update affected showcase docs (`apps/showcase/pages/blocks/charts/**`), MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`), and `.agents/skills/katlux-components/**`

---

## 3. Acceptance Criteria

- [ ] All 6 chart components (`KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`) consume `error` (and `reload`) from `useChartData` instead of discarding it
- [ ] Each chart component surfaces fetch/provider errors consistently (e.g. emits an `error` event and/or provides an `#error` slot with a sensible default fallback state so failures are not silently hidden behind an empty canvas)
- [ ] Unit tests verify that `useChartData` errors propagate to the chart component UI/emits and clear cleanly on successful reload
- [ ] Affected showcase docs, MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`), and `.agents/skills/katlux-components/**` are updated; `npm run ai:test` and `npm run ai:check` pass
