# [TASK-085] Default fetchAll to true for Server Providers in useChartData

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/block-charts
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`useChartData` (`packages/katlux-block-charts/src/runtime/composables/useChartData.ts:148-153`) only invokes `provider.fetchAll()` when `options?.fetchAll` is explicitly `true`, and none of the 6 chart components (`KBarChart`, `KLineChart`, `KAreaChart`, `KPieChart`, `KScatterChart`, `KHeatMap`) pass `{ fetchAll: true }`. As a result, charts bound to a server provider display only a single page (`pageSize: 10`) by default.

---

## 2. Scope & Requirements

- Update `extractProviderItems` and `useChartData` in `@katlux/block-charts` to read the unpaginated dataset from server providers.
- Default `fetchAll` to `true` for server providers (`CFlatServerDataProvider`, `CAPIFlatServerDataProvider`, `CTreeServerDataProvider`, `CAPITreeServerDataProvider`) unless explicitly opted out via `{ fetchAll: false }`.
- Automatically re-fetch via `fetchAll()` when the server provider's `filter` or `sortList` changes.
- Add unit tests verifying charts bound to a server provider automatically render all data points by default without requiring manual `{ fetchAll: true }`.

---

## 3. Acceptance Criteria

- [x] Update `extractProviderItems` and `useChartData` in `@katlux/block-charts` (`packages/katlux-block-charts/src/runtime/composables/useChartData.ts`) to read the unpaginated dataset from server providers.
- [x] Default `fetchAll` to `true` for server providers (`CFlatServerDataProvider`, `CAPIFlatServerDataProvider`, `CTreeServerDataProvider`, `CAPITreeServerDataProvider`) unless explicitly opted out via `{ fetchAll: false }`.
- [x] Automatically re-fetch via `fetchAll()` when the server provider's `filter` or `sortList` changes.
- [x] Add unit tests verifying charts bound to a server provider automatically render all data points by default without requiring manual `{ fetchAll: true }`.
