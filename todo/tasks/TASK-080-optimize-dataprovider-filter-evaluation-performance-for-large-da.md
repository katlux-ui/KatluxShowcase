# [TASK-080] Optimize DataProvider Filter Evaluation, Batch Ingestion Complexity, Cache Eviction & Encrypted Sort Performance for Large Datasets

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/utils/filterLogic.ts`, `packages/katlux-providers/services/DataProvider/**`)
- **Type**: `Performance / Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-18

---

## 1. Objective

1. **1M-Row Filter Evaluation Overhead (`filterLogic.ts`)**:
   Filtering 1,000,000 records in `CFlatClientDataProvider.setFilter()` (`large-dataset-perf.spec.ts`) takes ~4,400ms in isolation and can time out (>30,000ms) under parallel `npm run ai:test` worker load because `filterLogic.ts` evaluates the filter tree dynamically on every row, re-normalizing constant filter values and inspecting filter object keys millions of times.
2. **Quadratic $O(B \cdot N \log N)$ Batch Ingestion, Missing Cache/Batch Eviction, Blocking `onDemandFilterPolicy`, and Unchunked Full-Dataset Decryption on Encrypted Sort (consolidated from `BUG-106`)**:
   - `CFlatClientDataProvider._setDataBatched` and `CTreeClientDataProvider._setDataBatchedTree` call `await this.loadPageData()` on every single batch inside the loop, re-running full `filterData(this.allData)` and `sortData(this.sortList, this.filteredData)` on every chunk (`1M` rows in `1,000`-row chunks => ~$10^9$ operations).
   - `CTreeClientDataProvider` and `CAPITreeClientDataProvider` call `mergeUniqueTreeRows` on every batch (rebuilding `new Set(existingData.map(...))`, cloning `allData`, and rebuilding `_staticNodesCache`), and `CAPITreeClientDataProvider.ingestAllBatches()` calls `loadBatch(b)` without `{ skipPageLoad: true }`.
   - `allData`, `loadedBatches`, `_decryptedCache` (`AEncryptedClientProvider.ts:19`), and `_decryptedNodeMap` (`CTreeClientDataProvider.ts:40`) have no bounded LRU eviction policy.
   - Default `onDemandFilterPolicy = 'ingestAll'` (`paginationBatchHelpers.ts:70-86`) synchronously blocks `setFilter` / `setSortList` / `loadPageData` until all batches download sequentially.
   - `CFlatClientDataProvider.ts:489-494` and `CTreeClientDataProvider.ts:406-411` call `await this.populateDecryptedCache(uncached)` on the entire dataset in a single block on first encrypted sort even when sortable `rangeBuckets[s.field]` are configured, and `prepareIncomingEncryptedRows` (`encryptionBatchHelpers.ts:65-66`) eagerly calls `populateDecryptedCache(rows)` on every incoming pre-encrypted batch.

---

## 2. Scope & Requirements

- 1. Pre-normalize constant filter values, compile `IDataFilter` into a specialized predicate closure once per `setFilter()` / `verifyServerCandidateRows()` call, and optimize `normalizeFilterValue` with an ASCII fast-path.
- 2. Avoid redundant per-batch `loadPageData()` / full filter+sort passes during `_setDataBatched`, `_setDataBatchedTree`, and background API batch streaming when the active page is already filled, and maintain an incremental `_knownIds` set in tree client providers.
- 3. Add bounded LRU eviction for `_decryptedCache` / `_decryptedNodeMap` and optional on-demand batch window eviction (`maxCachedBatches`), and make `onDemandFilterPolicy: 'ingestAll'` apply to loaded rows immediately while streaming remaining batches asynchronously in the background.
- 4. Skip full-dataset `populateDecryptedCache` on encrypted sort when `rangeBuckets[s.field]` covers the sorted field(s), stop eager batch-level `populateDecryptedCache` on pre-encrypted ingestion, and chunk/yield full-dataset decryption with `isStale()` guards when required.

---

## 3. Notes

### Baseline Analysis (Measured on `large-dataset-perf.spec.ts`)
- Creating 1,000,000 records + `setData()`: **~155ms**
- `setFilter()` with compound `OR` + `IN` on 1,000,000 records: **~4,402ms** (~4.4 µs per record), which can exceed the 30,000ms test timeout under parallel `npm run ai:test` worker load.
- Subsequent `setCurrentPage(2)` / `setCurrentPage(3)`: **~0.02–0.04ms** (O(1) slice from `_rowMap`).

### Root Causes Identified in `filterLogic.ts`
1. **Re-normalizing the constant filter value 2,000,000 times:**
   In `compareContains` (`packages/katlux-providers/services/utils/filterLogic.ts#L62-L64`), `normalizeFilterValue(filterValue, options)` is called on **every single row** (and for both branches of the `OR` filter = 2M times) instead of being pre-normalized once before the loop.
2. **Per-row `normalizeFilterValue(rowValue, options)`:**
   Every row's `title` and `description` goes through locale/Unicode normalization (`toLocaleLowerCase` / `normalize`), which is significantly slower than raw `.includes()`.
3. **Dynamic object inspection per row:**
   `evaluateFilter` + `compareOr` + `compareIn` dynamically inspect the filter object structure (`Object.keys` / `Object.values` / operator dispatch) 2,000,000 times instead of compiling the filter into a fast predicate once.

---

## 4. Acceptance Criteria

- [ ] Pre-normalize constant `filterValue`s once per filter evaluation pass (instead of per row in `compareContains` / `compareEqual` / `compareIn`).
- [ ] Compile `IDataFilter` trees into a specialized predicate function once before iterating over dataset rows (eliminating per-row `Object.keys` / `Object.values` / operator dispatch overhead).
- [ ] Optimize `normalizeFilterValue` fast-path for ASCII strings when no locale/custom normalization is required.
- [ ] Benchmark `large-dataset-perf.spec.ts` (1,000,000 records compound `OR` + `IN` filter) and verify significant speedup from the ~4,400ms baseline without timeout under parallel `npm run ai:test` load.
- [ ] Ensure all existing `DataProvider` and `filterLogic` tests pass with identical semantics.
