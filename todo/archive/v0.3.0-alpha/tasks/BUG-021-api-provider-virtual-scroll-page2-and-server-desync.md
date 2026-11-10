# [BUG-021] API Client Provider Virtual Scroll Fails on Page 2 and Server Provider Window Desync

- **Status**: `[x] DONE`
- **Priority**: `P1 (Critical / Functional)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers`, `@katlux/toolkit` / `CAPIFlatClientDataProvider.ts`, `KDatatable.vue`
- **Related Files**: `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts:53-55, 69-70`, `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts:156`, `packages/katlux-providers/services/DataProvider/ADataProvider.ts:115-128`, `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue:452-469`
- **Assignee**: Unassigned

---

## Description

Virtual and infinite scrolling with API and server data providers suffers from two synchronization defects:

1. **Client API Provider Fails to Load Page 2 (`CAPIFlatClientDataProvider`)**:
   - `onDataReceived` sets `this.rowCount` to the server's total item count (e.g. 50 items).
   - Immediately afterward, `_computeFilteredAndSorted()` executes and overwrites `this.rowCount = this._filteredData.length` (which is only the current page size, e.g. 10 items).
   - Because `this.rowCount` becomes 10, the getter `hasMore` evaluates `this._allData.length < this.rowCount` -> `10 < 10 = false`.
   - Any invocation of `loadMore()` aborts on line 70 (`if (!this.hasMore) return;`), rendering page 2 impossible to load.

2. **Server Provider Window Desync (`CAPIFlatServerDataProvider`)**:
   - For server-side data providers, `loadMore()` delegates to `nextPage()`, which shifts the window instead of accumulating rows. Page 1 rows vanish from the DOM as the user scrolls down.
   - If the server API returns the entire cumulative dataset instead of a slice, page 2 responses append duplicate copies of previous rows into `allData`.
   - Existing component tests never mount a `KDatatable` with an API or Server provider in virtual scroll mode.

---

## Acceptance Criteria

1. **Authoritative `rowCount` in Accumulating / Virtual Scroll Mode**:
   - In `CAPIFlatClientDataProvider` and `CFlatClientDataProvider`, `_computeFilteredAndSorted()` must not overwrite `this.rowCount` with the accumulated page slice count when a total row count from the server response is available.
   - `hasMore` must accurately reflect whether `this._allData.length < totalServerRowCount`.
2. **True Row Accumulation for Virtual Scrolling**:
   - `CAPIFlatClientDataProvider.loadMore()` must correctly append newly received page records to `allData` without duplicates.
   - For server data providers in virtual scroll mode, define clear accumulation behavior or disallow virtual scroll mode on providers that cannot accumulate.
3. **Component Mount Test**:
   - Create a component mount test mounting `KDatatable` with `CAPIFlatClientDataProvider` and `virtualScroll: true`, scrolling to the bottom, triggering `loadMore()`, and asserting that Page 2 rows are appended to the rendered table.
