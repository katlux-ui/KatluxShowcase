# [BUG-100] Server Provider fetchAll() Overwritten by In-Flight/Subsequent Page Loads & Chart Server fetchAll Defaults to Single Page

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/**`), `@katlux/block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned

---

## 1. Objective

1. **Reverse race and page-navigation overwrite of `fetchAll()` dataset (`CAPIFlatServerDataProvider.ts:41`, `CFlatServerDataProvider.ts:298, 307, 408, 448, 541`)**:
   While `CFlatServerDataProvider.fetchAll()` now uses `{ sideChannel: true }` so it does not overwrite `pageData` or increment `_requestGeneration`, `fetchAll()` stores its unpaginated result in `this._allData = rows` (`CFlatServerDataProvider.ts:541`). However, `CAPIFlatServerDataProvider.onDataReceived` (`L41`) and `CFlatServerDataProvider._runLoadPageData` (`L298, 307, 408, 448`) ALSO assign `this._allData = rows` (the single 10-row page!) on every normal paginated load. Consequently, if an in-flight `loadPageData()` resolves *after* `fetchAll()`, or if a user navigates to page 2 in a `KDatatable` sharing the provider with a chart, `this._allData` is overwritten with the single page's rows and `this.notify()` causes `useChartData` to collapse back to a single page.
2. **Chart `fetchAll` for server providers is opt-in instead of default (`useChartData.ts:148-153`, chart components)**:
   `useChartData` only invokes `provider.fetchAll()` when `options?.fetchAll` is explicitly `true`, and none of the 6 chart components (`KBarChart`, `KLineChart`, `KAreaChart`, `KPieChart`, `KScatterChart`, `KHeatMap`) pass `{ fetchAll: true }`. As a result, charts bound to a server provider still display only a single page (`pageSize: 10`) by default.
3. **Missing `fetchAll()` on server tree providers**:
   `CTreeServerDataProvider` and `CAPITreeServerDataProvider` do not implement `fetchAll()`.

---

## 2. Scope & Requirements

- 1. Store unpaginated `fetchAll()` rows in a dedicated property on `CFlatServerDataProvider` / `CTreeServerDataProvider` that is not overwritten by paginated `loadPageData()` or `onDataReceived`, and invalidate it when `filter`, `sortList`, `setAPIUrl`, or `refresh` changes.
- 2. Update `extractProviderItems` and `useChartData` in `@katlux/block-charts` to read the unpaginated dataset and default `fetchAll` to `true` for server providers (re-running `fetchAll()` when filter/sort changes).
- 3. Implement `fetchAll()` on `CTreeServerDataProvider`.

---

## 3. Acceptance Criteria

- [ ] Separate the unpaginated `fetchAll()` dataset storage (e.g. `_unpaginatedData` / `allData`) from single-page `_allData` / `pageData` in `CFlatServerDataProvider` and `CAPIFlatServerDataProvider` so that in-flight or subsequent `loadPageData()` calls and `onDataReceived` callbacks never overwrite the unpaginated dataset fetched by `fetchAll()`.
- [ ] Invalidate (and when subscribed by charts, allow re-fetching) the cached unpaginated `fetchAll()` dataset on `CFlatServerDataProvider` whenever `filter`, `sortList`, `refresh()`, or mutations (`create`, `update`, `delete`) occur.
- [ ] Implement `fetchAll()` on `CTreeServerDataProvider` (and `CAPITreeServerDataProvider`) using `{ sideChannel: true }` and `pageSize: 0` without mutating `pageData`, `currentPage`, or `_requestGeneration`.
- [ ] In `useChartData.ts` (`packages/katlux-block-charts/src/runtime/composables/useChartData.ts`), default `fetchAll` to `true` for server providers (`CFlatServerDataProvider`, `CAPIFlatServerDataProvider`, `CTreeServerDataProvider`, `CAPITreeServerDataProvider`) unless explicitly opted out via `{ fetchAll: false }`, and automatically re-fetch via `fetchAll()` when the server provider's `filter` or `sortList` changes.
- [ ] Add unit tests verifying: (a) concurrent `loadPageData()` + `fetchAll()` race where `loadPageData()` finishes after `fetchAll()`, (b) table page navigation (`setCurrentPage(2)`) on a server provider shared with a chart does not truncate the chart to 1 page, and (c) charts bound to a server provider automatically render all data points by default without requiring manual `{ fetchAll: true }`.
