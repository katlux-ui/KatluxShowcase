# [BUG-100] Flat Server Provider fetchAll() Overwritten by In-Flight/Subsequent Page Loads

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

While `CFlatServerDataProvider.fetchAll()` now uses `{ sideChannel: true }` so it does not overwrite `pageData` or increment `_requestGeneration`, `fetchAll()` stores its unpaginated result in `this._allData = rows` (`CFlatServerDataProvider.ts:541`). However, `CAPIFlatServerDataProvider.onDataReceived` (`L41`) and `CFlatServerDataProvider._runLoadPageData` (`L298, 307, 408, 448`) ALSO assign `this._allData = rows` (the single 10-row page) on every normal paginated load. Consequently, if an in-flight `loadPageData()` resolves after `fetchAll()`, or if a user navigates to page 2 in a `KDatatable` sharing the provider, `this._allData` is overwritten with the single page's rows.

---

## 2. Scope & Requirements

- Store unpaginated `fetchAll()` rows in a dedicated property on `CFlatServerDataProvider` that is not overwritten by paginated `loadPageData()` or `CAPIFlatServerDataProvider.onDataReceived`.
- Invalidate the unpaginated dataset when `filter`, `sortList`, `setAPIUrl`, `refresh()`, or mutations (`create`, `update`, `delete`) occur.

---

## 3. Acceptance Criteria

- [x] Separate the unpaginated `fetchAll()` dataset storage (e.g. `_unpaginatedData` / `allData`) from single-page `_allData` / `pageData` in `CFlatServerDataProvider` and `CAPIFlatServerDataProvider` so that in-flight or subsequent `loadPageData()` calls and `onDataReceived` callbacks never overwrite the unpaginated dataset fetched by `fetchAll()`.
- [x] Invalidate (and when subscribed by charts, allow re-fetching) the cached unpaginated `fetchAll()` dataset on `CFlatServerDataProvider` whenever `filter`, `sortList`, `refresh()`, or mutations (`create`, `update`, `delete`) occur.
- [x] Implement `fetchAll()` on `CTreeServerDataProvider` (and `CAPITreeServerDataProvider`) using `{ sideChannel: true }` and `pageSize: 0` without mutating `pageData`, `currentPage`, or `_requestGeneration`.
- [x] In `useChartData.ts` (`packages/katlux-block-charts/src/runtime/composables/useChartData.ts`), default `fetchAll` to `true` for server providers (`CFlatServerDataProvider`, `CAPIFlatServerDataProvider`, `CTreeServerDataProvider`, `CAPITreeServerDataProvider`) unless explicitly opted out via `{ fetchAll: false }`, and automatically re-fetch via `fetchAll()` when the server provider's `filter` or `sortList` changes.
- [x] Add unit tests verifying: (a) concurrent `loadPageData()` + `fetchAll()` race where `loadPageData()` finishes after `fetchAll()`, (b) table page navigation (`setCurrentPage(2)`) on a server provider shared with a chart does not truncate the chart to 1 page, and (c) charts bound to a server provider automatically render all data points by default without requiring manual `{ fetchAll: true }`.
