# [BUG-050] Virtual Scroll with Paginated `CAPIFlatClientDataProvider` & Server Providers (`CFlatServerDataProvider`, `CAPIFlatServerDataProvider`) Fails to Accumulate Page 2+ in `KDatatable`

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Urgent / Blocker)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers`, `@katlux/toolkit`
- **Related Files**:
  - `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`
  - `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts`
  - `packages/katlux-providers/services/DataProvider/CFlatServerDataProvider.ts`
  - `packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts`
  - `tests/toolkit/KDatatable.virtual.test.ts`
- **Assignee**: Unassigned

---

## 1. Problem Statement & Root Cause

In `[BUG-021]`, `_expectedRowCount` preservation and `loadMore()` row accumulation/deduplication were added to `CAPIFlatClientDataProvider`, `CFlatServerDataProvider`, and `CAPIFlatServerDataProvider`. However, those providers were only tested by calling `await provider.loadMore()` directly in isolation (`CAPIFlatClientDataProvider.typing.spec.ts`).

When a paginated `CAPIFlatClientDataProvider` (where the server returns page 1 with 10 rows and `rowCount: 100`) or a server provider (`CFlatServerDataProvider` / `CAPIFlatServerDataProvider`) is actually mounted inside `KDatatable` or `KDataIterator` with `:virtualScroll="true"`, loading page 2+ on scroll fails for three reasons:

1. **`processPageQueue` Calls `dp.setCurrentPage(p)` Instead of Accumulating**:
   - In `useVirtualDataset.ts` (`L354-L402`), `ensureVisiblePagesLoaded` queues visible page numbers and calls `dp.setCurrentPage(nextPage)`.
   - On `CFlatServerDataProvider` and `CAPIFlatServerDataProvider`, `setCurrentPage(2)` executes with `_isAccumulating = false`, which **replaces** `_allData` and `pageData` with page 2's 10 rows (destroying page 1's rows in `_allData`). Because `_allData` now has length 10 (indices `0..9`), `useVirtualScroll` slicing `items.slice(startIndex, endIndex)` at indices `10..20` produces an empty array `[]`!
   - On a paginated `CAPIFlatClientDataProvider` (without `batchSize`), `setCurrentPage(2)` advances `this._currentPage = 2` and slices `_rowMap.slice(10, 20)` -> `[]` without making a network request. Worse, because `this._currentPage` is mutated by `setCurrentPage`, subsequent `hasMore` / `loadMore()` calculations use the corrupted `currentPage`.

2. **Virtual Spacer Height vs. Loaded Items Mismatch Blocks `onThresholdReach` (`loadMore`)**:
   - In `useVirtualDataset.ts` (`L286-L299`), `totalCount` is set to `dp.rowCount` (e.g., `100` rows -> `4000px` total scroll height), even when `datasetItems` (`allData`) only contains the 10 rows loaded from page 1 (`400px` of actual rows).
   - `useVirtualScroll`'s `onThresholdReach` (which invokes `dp.loadMore()`) only fires when `scrollHeight - (scrollTop + clientHeight) <= scrollThreshold` (`100px` from the bottom of the `4000px` container).
   - Consequently, when the user scrolls past row 10 (`scrollTop = 400px`), `onThresholdReach` does not fire; the user sees empty space from `400px` to `3900px` unless `ensureVisiblePagesLoaded` triggers accumulation whenever `endIndex > datasetItems.value.length`.

3. **Missing Component-Level Virtual Scroll Tests for Multi-Page API & Server Providers**:
   - In `tests/toolkit/KDatatable.virtual.test.ts` (`L474-L538`), the `CAPIFlatClientDataProvider` virtual scroll test mocks all 30 rows returned in the initial HTTP response (`allUsers.length === 30`), never testing a paginated API response (`rows.length < rowCount`) or mounting `CFlatServerDataProvider` / `CAPIFlatServerDataProvider` in virtual mode.

---

## 2. Proposed Solution

1. **Trigger `loadMore()` / Progressive Accumulation When Virtual Window Reaches Loaded Boundary**:
   - In `useVirtualDataset.ts` (`ensureVisiblePagesLoaded`), when `virtualScroll` is enabled and `endIndex > datasetItems.value.length` while `dp.hasMore` is `true` (and `dp.batchLoad !== 'onDemand'`), trigger `dp.loadMore()` so paginated API and server providers progressively accumulate pages as the user scrolls toward the end of currently loaded items — or size `totalCount` / trigger `loadMore` when the visible window approaches `datasetItems.value.length`.
2. **Decouple `processPageQueue` from `setCurrentPage` (Coordinate with `[BUG-049]`)**:
   - Never call `dp.setCurrentPage(nextPage)` from `useVirtualDataset`'s virtual window loader, ensuring `CFlatServerDataProvider` and `CAPIFlatServerDataProvider` never overwrite `_allData` during virtual scrolling, and `CAPIFlatClientDataProvider` never corrupts `_currentPage` before `loadMore()` runs.
3. **Track Loaded Page Count Separately from `currentPage` in `loadMore()`**:
   - In `CAPIFlatClientDataProvider`, `CFlatServerDataProvider`, and `CAPIFlatServerDataProvider`, calculate the next page to fetch in `loadMore()` from the number of accumulated rows/pages (`Math.floor(this.allData.length / this.pageSize) + 1` or a dedicated `_loadedPage` counter) rather than relying solely on `this.currentPage`.

---

## 3. Acceptance Criteria

- [x] Mounting `KDatatable` with `:virtualScroll="true"` and a `CAPIFlatClientDataProvider` whose API returns 10 rows per page (`rowCount: 30`) automatically fetches and accumulates page 2 (`pageNumber: 2`) and page 3 (`pageNumber: 3`) as the user scrolls down, preserving page 1 rows in the virtual list.
- [x] Mounting `KDatatable` with `:virtualScroll="true"` and `CFlatServerDataProvider` or `CAPIFlatServerDataProvider` (`pageSize: 10, rowCount: 30`) accumulates pages 1, 2, and 3 into `allData` on scroll without losing earlier pages or rendering blank windows.
- [x] If the server returns the full dataset on page 2, deduplication by `idKey` prevents duplicate rows in `allData`.
- [x] Component-level Vitest specs in `tests/toolkit/KDatatable.virtual.test.ts` mount `KDatatable` in virtual mode with multi-page `CAPIFlatClientDataProvider`, `CFlatServerDataProvider`, and `CAPIFlatServerDataProvider` and verify DOM rows across pages 1 -> 2 -> 3.

