# [TASK-240] Expose fetchAll opt-out prop across all 6 chart components and support reactive fetchAll in useChartData

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:34:13.969Z
- **Updated**: 2026-12-22
- **Closed At**: 2026-12-22T22:35:39.884Z

---

## 1. Objective

`useChartData` triggers `provider.fetchAll()` by default for server providers (downloading the entire dataset) and supports opting out via `options.fetchAll = false`. However, none of the 6 chart components (`KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`) exposes a `fetchAll` prop or passes any options to `useChartData(dataRef)`, leaving component consumers with no way to opt out of full-dataset downloads. Additionally, `IUseChartDataOptions.fetchAll` is currently a static boolean rather than reactive, so prop changes would not reactively toggle full-dataset fetching.

---

## 2. Scope & Requirements

- `packages/katlux-block-charts/src/runtime/composables/useChartData.ts` — accept `boolean | Ref<boolean> | (() => boolean)` for `options.fetchAll` and watch/react when it toggles (cancelling in-flight `fetchAll` when disabled, triggering when enabled)
- `packages/katlux-block-charts/src/runtime/components/{KAreaChart,KBarChart,KHeatMap,KLineChart,KPieChart,KScatterChart}/*.vue` — add `fetchAll?: boolean` prop (default `true`) and pass reactive `() => props.fetchAll` to `useChartData`
- `packages/katlux-block-charts/tests/**` — add unit tests for `fetchAll: false` prop opt-out and reactive toggling
- Update affected showcase docs (`apps/showcase/pages/blocks/charts/**`), MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`), and `.agents/skills/katlux-components/**`

---

## 3. Acceptance Criteria

- [x] All 6 chart components (`KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`) expose a `fetchAll?: boolean` prop (default `true` for backward compatibility) and forward it to `useChartData`
- [x] `useChartData` accepts a reactive `fetchAll` option (`boolean | Ref<boolean> | (() => boolean)`) so toggling `fetchAll` at runtime cancels/skips `fetchAll()` when `false` and triggers it when re-enabled
- [x] Unit tests cover `fetchAll: false` opt-out on chart components and reactive toggling in `useChartData`
- [x] Affected showcase docs, MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`), and `.agents/skills/katlux-components/**` are updated; `npm run ai:test` and `npm run ai:check` pass
