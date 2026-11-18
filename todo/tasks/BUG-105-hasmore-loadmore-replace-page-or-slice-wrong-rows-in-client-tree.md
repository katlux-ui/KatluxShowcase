# [BUG-105] Turn loadMore() Into an Alias for nextPage(), Remove pageData Accumulation, and Fix Reactive Provider-Swap Invalidation in useVirtualDataset

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/**`), `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`, `useDataProvider.ts`, `virtualDataset/cacheStateHelpers.ts`), `@katlux/block-ecommerce` (`packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.vue`)
- **Type**: `Refactor / Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-18

---

## 1. Objective

1. **`loadMore()` `pageData` accumulation breaks single-page invariants and virtual scrolling**:
   `loadMore()` currently attempts to mutate `pageData` into an ever-growing multi-page accumulated buffer while keeping `currentPage = 1`. This violates `ADataProvider`'s single-page `pageData` invariant and requires complex accumulation tracking (`_loadedThroughPage`, `_loadedQuerySignature`, `_applyingAccumulation`, `_loadMoreInFlight`, `_inFlightLoadMore`, `_isAccumulating`, `mergeUniqueRows`, `_rowIdentity`, `applyAccumulatedPageData`, `fetchPageForLoadMore`) across all 8 DataProvider classes and `useVirtualDataset` (`isProviderAccumulating` / `classifyVirtualStateChange`).
   - Virtual scrolling (`useVirtualDataset`) already resolves visible windows via random-access `resolveRangeRows(startIndex, endIndex)` and `ensureRangeLoaded(startIndex, endIndex)`. Calling `dp.loadMore()` inside `useVirtualDataset` duplicates fetches and forces fragile cache-preservation heuristics in `cacheStateHelpers.ts`.
   - `KCombobox` does not use `provider.loadMore()` at all — it manages its own `loadedOptions` and calls `setCurrentPage(nextPage)`.
   - Turning `loadMore()` into a simple alias for `nextPage()` (and removing `pageData` accumulation) eliminates the entire class of `hasMore`/`loadMore` accumulation bugs across server, client, and tree providers.

2. **Non-reactive `rawProvider` in `useDataProvider` / `useVirtualDataset` (consolidated from `BUG-092`)**:
   - `useDataProvider.ts:385-387` exposes `get rawProvider() { return activeProvider }` where `activeProvider` is a non-reactive plain `let`, making `watch(() => dpBridge.rawProvider, () => invalidateCache())` in `useVirtualDataset.ts:395` dead code.
   - Removing `isProviderAccumulating` and making provider identity reactive (plus checking provider identity in `classifyVirtualStateChange`) guarantees that swapping to a different provider with overlapping row IDs always purges `deliveredRowsCache` and `deliveredIndexCache`.

---

## 2. Scope & Requirements

- 1. In `ADataProvider.ts`, make `loadMore()` an alias for `this.nextPage()`, simplify `hasMore` to `(this._currentPage * this._pageSize) < this._rowCount`, and remove `_loadedThroughPage`, `_loadedQuerySignature`, `_applyingAccumulation`, `_loadMoreInFlight`, `_rowIdentity`, `mergeUniqueRows`, `applyAccumulatedPageData`, and `fetchPageForLoadMore`.
- 2. Remove custom `loadMore()` overrides and accumulation branches from `CFlatClientDataProvider`, `CAPIFlatClientDataProvider`, `CTreeClientDataProvider`, `CFlatServerDataProvider`, `CAPIFlatServerDataProvider`, and `CTreeServerDataProvider`.
- 3. Remove `dp.loadMore()` calls from `useVirtualDataset.ts` and `KProductList.vue`, and remove `isProviderAccumulating` / `'accumulate'` classification from `packages/katlux-toolkit/src/runtime/composables/virtualDataset/cacheStateHelpers.ts`.
- 4. Make `rawProvider` reactive in `useDataProvider.ts`, include provider instance identity in `IVirtualProviderSnapshot` / `classifyVirtualStateChange`, and add unit tests for overlapping-ID provider swaps and `loadMore() -> nextPage()` alias behavior.

---

## 3. Notes

Criteria [0]..[5] from the initial accumulation draft are superseded by criteria [6]..[9]: loadMore() is now a pure alias for nextPage() without multi-page pageData accumulation, and virtual scrolling relies exclusively on resolveRangeRows / ensureRangeLoaded.

---

## 4. Notes

Architecture Decision (Confirmed): `loadMore()` is strictly an alias for `this.nextPage()`, and all `pageData` multi-page accumulation state/methods (`_loadedThroughPage`, `_loadedQuerySignature`, `_applyingAccumulation`, `_loadMoreInFlight`, `_inFlightLoadMore`, `_isAccumulating`, `mergeUniqueRows`, `_rowIdentity`, `applyAccumulatedPageData`, `fetchPageForLoadMore`, and `isProviderAccumulating` in `useVirtualDataset`) must be removed. Acceptance Criteria [6]–[9] supersede the legacy accumulation criteria [0]–[5].

---

## 5. Notes

**IMPORTANT ARCHITECTURAL DECISION (`loadMore()` Alias Mandate)**:
Acceptance Criteria `[0]` through `[5]` (from the initial accumulation draft) are **superseded** by Acceptance Criteria `[6]` through `[9]`. Do **NOT** retain or fix `pageData` accumulation in `loadMore()`. Instead:
1. Make `ADataProvider.loadMore()` a direct alias for `this.nextPage()`.
2. Simplify `hasMore` to `(this._currentPage * this._pageSize) < this._rowCount`.
3. Completely remove all `pageData` accumulation state and helpers (`_loadedThroughPage`, `_loadedQuerySignature`, `_applyingAccumulation`, `_loadMoreInFlight`, `_rowIdentity`, `mergeUniqueRows`, `applyAccumulatedPageData`, `fetchPageForLoadMore`, `isProviderAccumulating`) across all 8 DataProvider classes, `useVirtualDataset.ts`, `cacheStateHelpers.ts`, and `KProductList.vue`.

---

## 6. Acceptance Criteria

- [ ] In `ADataProvider.setFilter`, `setSortList`, and `setPageSize` (`ADataProvider.ts:571-614, 648-663`), reset `this._loadedThroughPage = null` immediately whenever the page is reset to `1` so `hasMore` never reads a stale `_loadedThroughPage` while a debounced or async load is pending.
- [ ] Fix `CFlatClientDataProvider.loadMore()` (`CFlatClientDataProvider.ts:565-576`) so that after loading any missing on-demand batch needed for the next page (or immediately when all batches are loaded / `batchSize === false`), it delegates to `super.loadMore()` (`ADataProvider.loadMore`) to accumulate the next page onto `pageData` without mutating `currentPage`.
- [ ] Fix `CAPIFlatClientDataProvider.loadMore()` (`CAPIFlatClientDataProvider.ts:251-298`) so that it accumulates the next page into `this.pageData` via `applyAccumulatedPageData` / `super.loadMore()` without mutating `this._currentPage` or calling `this.nextPage()` (which replaces `pageData` instead of accumulating).
- [ ] Fix `CTreeClientDataProvider` and `CAPITreeClientDataProvider` `loadMore()` / `fetchPageForLoadMore(page)` (`CTreeClientDataProvider.ts:509-520, 592-595`, `CAPITreeClientDataProvider.ts:436`) so that: (a) `fetchPageForLoadMore(page)` uses `paginateTreeNodes(this.allVisibleNodes, this.pageSize, page, this.paginateBy, this._nodeMap)` (correctly supporting `paginateBy: 'root'` as well as `'all'`) and decrypts uncached nodes in that page slice, and (b) in `onDemand` mode with missing batches, `loadBatch` + `loadMore` accumulates the next page onto `pageData` rather than resetting `pageData` to page 1.
- [ ] In `ADataProvider.mergeUniqueRows` / `_rowIdentity` (`ADataProvider.ts:59-98`), only deduplicate rows that have an explicit row ID (`record[idKey] ?? record.id ?? record._id` or `__treeNode.id`) or identical object reference (`row`), so legitimately distinct ID-less rows with identical field values across pages are not silently dropped now that `CAPIFlatServerDataProvider.onDataReceived` skips `_isAccumulating`.
- [ ] Add unit tests covering `hasMore` and `loadMore` accumulation across `CFlatClientDataProvider`, `CAPIFlatClientDataProvider`, `CTreeClientDataProvider` (both `paginateBy: 'all'` and `paginateBy: 'root'`, and `onDemand`), `CAPITreeClientDataProvider`, `CFlatServerDataProvider` (with ID-less identical-content rows across pages), and `CTreeServerDataProvider`.
- [ ] In ADataProvider.ts, make loadMore() a direct alias for this.nextPage(), simplify hasMore to (this._currentPage * this._pageSize) < this._rowCount, and remove _loadedThroughPage, _loadedQuerySignature, _applyingAccumulation, _loadMoreInFlight, _rowIdentity, mergeUniqueRows, applyAccumulatedPageData, and fetchPageForLoadMore.
- [ ] Remove custom loadMore() overrides and pageData-accumulation state/branches from CFlatClientDataProvider, CAPIFlatClientDataProvider, CTreeClientDataProvider, CAPITreeClientDataProvider, CFlatServerDataProvider, CAPIFlatServerDataProvider, and CTreeServerDataProvider, while preserving CTreeServerDataProvider's internal side-channel page fetch helper for resolveRangeRows(startIndex, endIndex).
- [ ] Remove dp.loadMore() calls from useVirtualDataset.ts (onThresholdReach and ensureVisiblePagesLoaded) and KProductList.vue, and remove isProviderAccumulating / 'accumulate' classification from virtualDataset/cacheStateHelpers.ts.
- [ ] Make rawProvider reactive in useDataProvider.ts, include provider instance identity in IVirtualProviderSnapshot / classifyVirtualStateChange, and verify with unit tests for loadMore() -> nextPage() alias behavior, server random-access virtual scrolling, and overlapping-ID provider swaps.
