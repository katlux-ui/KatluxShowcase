# [TASK-302] Align CFlatClientDataProvider batchProgress with cumulative fetched count and evaluate sparse array copying under maxCachedBatches eviction

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`)
- **Type**: `Enhancement`
- **Assignee**: Unassigned
- **Created At**: 2026-12-24T23:18:39.425Z

---

## 1. Objective

Two minor caveats remain after batch eviction was wired into `CFlatClientDataProvider` and `CAPIFlatClientDataProvider`:\n\n1. **`batchProgress` inconsistency in `CFlatClientDataProvider._setDataBatched`**: Unlike `CAPIFlatClientDataProvider._streamRemainingBatches` (which tracks cumulative fetched rows so `batchProgress` progresses smoothly to `{ loaded: total, total, percent: 100 }`), `CFlatClientDataProvider.ts` (L221-L234) still passes `this._countDefinedRows()` (retained rows only). When `maxCachedBatches` evicts earlier batches, intermediate progress plateaus at `maxCachedBatches * batchSize / total` and finishes with `{ loaded: <retained>, total, percent: 100 }`.\n2. **Sparse array length during forward streaming**: Evicting earlier batches replaces slots with `undefined` and only pops trailing `undefined` slots. Retained row objects stay bounded to `maxCachedBatches * batchSize`, but `allData.length` still grows to the highest loaded index and `this.allData.concat(...)` copies the sparse-length array on each chunk.

---

## 2. Scope & Requirements

- `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts` — track cumulative fetched rows in `_setDataBatched` for `batchProgress` (matching `CAPIFlatClientDataProvider._streamRemainingBatches`), and evaluate/document sparse array length copying behavior during forward streaming with `maxCachedBatches` eviction.
- `packages/katlux-providers/tests/DataProvider/CFlatClientDataProvider.batch.spec.ts` — add assertions verifying `batchProgress` reflects cumulative fetched counts under `maxCachedBatches` eviction.

---

## 3. Acceptance Criteria

- [ ] Track cumulative fetched rows in `CFlatClientDataProvider._setDataBatched` so `batchProgress` reports true streaming progress (`loaded` up to `total`, `percent: 100`) instead of plateauing at retained row count when `maxCachedBatches` evicts earlier batches.
- [ ] Add unit test(s) in `CFlatClientDataProvider.batch.spec.ts` verifying `batchProgress` progression and completion values under `maxCachedBatches` eviction during `batchLoad: 'initially'`.
- [ ] Document or evaluate sparse-array growth behavior (`allData.length` and `allData.concat(...)` copying during forward streaming with eviction) and confirm no regression for index-addressed virtual scrolling.
