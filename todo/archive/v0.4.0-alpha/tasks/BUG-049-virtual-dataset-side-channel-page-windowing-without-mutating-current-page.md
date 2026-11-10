# [BUG-049] `useVirtualDataset`: Fetch & Decrypt Visible Window Slices via Side Channel Without Mutating `dp.currentPage`

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Urgent / Blocker)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/providers`
- **Related Files**:
  - `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`
  - `packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.logic.ts`
  - `packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.logic.ts`
  - `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`
  - `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts`
  - `tests/toolkit/KPagination.url.test.ts`
- **Assignee**: Unassigned

---

## 1. Problem Statement & Root Cause

In `[BUG-022]`, `KDatatable` and `KDataIterator` were updated to hide their internal `KPagination` footer when `virtualScroll` is enabled and to skip emitting `update:currentPage` in `KDatatable.logic.ts` (`L168`) and `KDataIterator.logic.ts` (`L107`).

However, the root cause in `useVirtualDataset.ts` (`L354-L406`) was left in place:
```ts
const processPageQueue = async () => {
	if (isFetchingPage || pageQueue.length === 0) return
	const nextPage = pageQueue.shift()!
	const dp = dpBridge.rawProvider as any
	if (dp && typeof dp.setCurrentPage === 'function') {
		isFetchingPage = true
		try {
			dp.setCurrentPage(nextPage)
			if (typeof dp.loadPageData === 'function') {
				const res = dp.loadPageData()
				if (res instanceof Promise) await res
			}
		} finally { ... }
	}
}
```

This causes three critical defects:
1. **`dp.currentPage` Mutation & External Pagination / URL Storm**:
   - Every scroll step across virtual window boundaries calls `dp.setCurrentPage(nextPage)`, mutating `dp.currentPage` and firing provider state notifications (`currentPage` in `_pendingChangedKeys`).
   - Any external `<KPagination :dataProvider="dp" urlPageParam="page" />` mounted on the page, or any parent component/composable watching `dp.currentPage` or `useDataProvider(dp).currentPage`, sees `currentPage` oscillate for every queued window page and executes `router.replace({ query: { page: N } })` on every scroll step.
2. **Duplicate `loadPageData()` Execution**:
   - `dp.setCurrentPage(nextPage)` already invokes `this.loadPageData()` internally (and is not awaited at `L361`), and `L363` immediately calls `dp.loadPageData()` a second time, doubling decryption and notification work for every scrolled page.
3. **Destructive Interaction with Server & Paginated API Providers**:
   - Calling `dp.setCurrentPage(nextPage)` on `CFlatServerDataProvider` or `CAPIFlatServerDataProvider` triggers a non-accumulating page fetch (`_isAccumulating = false`), wiping out previously loaded pages instead of accumulating rows for virtual scrolling (see `[BUG-050]`).

---

## 2. Proposed Solution

1. **Side-Channel Window Slice Resolution on DataProviders**:
   - Add a side-channel method on `CFlatClientDataProvider` / `AEncryptedClientProvider` (e.g., `resolveRangeRows(startIndex: number, endIndex: number): Promise<TRow[]>` or `getWindowRows(startIndex: number, endIndex: number): Promise<TRow[]>`) that:
     - Ensures any on-demand batches covering `[startIndex, endIndex)` are loaded (`ensureRangeLoaded(startIndex, endIndex)`).
     - Slices `_rowMap.slice(startIndex, endIndex)` and, if encryption is enabled, decrypts and verifies only that slice (populating `decryptedCache` if configured) and returns the decrypted rows **without** reading or mutating `this._currentPage` or `this.pageData`.
2. **Replace `dp.setCurrentPage(nextPage)` in `useVirtualDataset.ts`**:
   - In `useVirtualDataset.ts`, update `ensureVisiblePagesLoaded` / `processPageQueue` to fetch and decrypt visible window slices via the side channel and merge the resulting rows directly into `deliveredRowsCache` without calling `dp.setCurrentPage(nextPage)`.
   - Ensure `dp.currentPage` remains untouched during virtual scrolling so external consumers, URL query sync (`urlPageParam`), and standalone `KPagination` instances never experience page oscillation.

---

## 3. Acceptance Criteria

- [x] Scrolling a `KDatatable` or `KDataIterator` with `:virtualScroll="true"` across multiple pages **never** calls `dp.setCurrentPage()` and **never** mutates `dp.currentPage`.
- [x] Encrypted rows in `CFlatClientDataProvider` and `CAPIFlatClientDataProvider` are still lazily decrypted for the visible virtual window via the side channel and cached in `deliveredRowsCache`.
- [x] Mounting an external `<KPagination :dataProvider="dp" urlPageParam="page" />` alongside a virtual-scrolling `KDatatable` sharing `dp` does not trigger `router.replace` or jump pages when scrolling the virtual table.
- [x] Add unit and integration tests in `tests/toolkit/KPagination.url.test.ts` and `useVirtualDataset.spec.ts` verifying `dp.currentPage` remains invariant (`1`) throughout virtual scrolling across pages 1..10.

