# [BUG-102] Client & Tree Batch Streaming, Optimistic Sparse On-Demand Mutations, _expectedRowCount Parity & Stale Response Guards

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`, `CAPIFlatClientDataProvider.ts`, `CTreeClientDataProvider.ts`, `CAPITreeClientDataProvider.ts`)
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-18

---

## 1. Objective

Several interrelated batch-streaming, sparse on-demand mutation, `_expectedRowCount`, and stale-response defects remain across `CFlatClientDataProvider`, `CAPIFlatClientDataProvider`, `CTreeClientDataProvider`, and `CAPITreeClientDataProvider` (consolidating `BUG-099`, `BUG-102`, and `BUG-103`):

1. **Active filter / root pagination overwrites `rowCount` and stops on-demand batch loading or tree background streaming (`BUG-099`)**:
   - `CFlatClientDataProvider.ts:604-605, 611`: `loadBatch()` and `ensureRangeLoaded()` pass `this.rowCount` (overwritten by `filteredData.length` under active filters) instead of `this._expectedRowCount ?? this.rowCount`.
   - `CAPIFlatClientDataProvider.ts:710`: `loadBatch()` emits `rowCount: this.rowCount` (filtered count) in `onBatchLoaded`.
   - `CTreeClientDataProvider.ts:191` & `CAPITreeClientDataProvider.ts:168-175, 255`: `_setDataBatchedTree` and `_tryHydrateTreeFromSsr` do not assign `this._expectedRowCount`, and `_fetchBatchedTree` (`L255`) checks `this.allData.length < this.rowCount` after `loadPageData()` has already set `this.rowCount` to batch 1's filtered or root-node count.
2. **Optimistic `create`/`delete` mutations corrupt sparse on-demand buffers and `rowCount` (`BUG-102`)**:
   - Setting `this.allData[appendIndex] = newItem` in `CAPIFlatClientDataProvider.create` (`L867`) inflates `this.allData.length` to `expectedTotal` (with `undefined` sparse holes), causing `this.allData.length >= expectedTotal` checks (`L247, 465, 566, 598`) to falsely conclude all batches are loaded, and allowing subsequent `loadBatch()` calls to overwrite the created slot or double-count `_optimisticRowCountDelta` (`L689-693`).
   - Deleting an ID from an unloaded batch yields `deletedCount === 0` (`L921-960`), leaving `_expectedRowCount` and `rowCount` unchanged.
   - `CAPIFlatClientDataProvider.create` (`L854-857`) forces `refresh(true)` when the server returns a direct item object `{ id, ... }` instead of `{ item }`, and `CAPITreeClientDataProvider.create`/`delete` (`L560-635`) do not maintain `_expectedRowCount`.
3. **Stale responses mutate `CAPITreeClientDataProvider` and `CAPIFlatClientDataProvider.setData()` (`BUG-103`)**:
   - `CAPIFlatClientDataProvider.setData()` (`L43-47`) does not call `_bumpRequestGeneration()`, abort `_abortController`, or stop `_isStreamingBatches`.
   - `CAPITreeClientDataProvider` lacks `_requestGeneration`, `_activeUrl`, and `_abortController` entirely (`L21-89, 135-157, 178-456, 524-558`).

---

## 2. Scope & Requirements

- 1. Use `this._expectedRowCount ?? this.rowCount` in `CFlatClientDataProvider.ensureRangeLoaded`/`loadBatch`, `CAPIFlatClientDataProvider.loadBatch`, `CTreeClientDataProvider._setDataBatchedTree`, and `CAPITreeClientDataProvider._tryHydrateTreeFromSsr`/`_fetchBatchedTree`.
- 2. Check `this.hasMissingBatches()` / `this._loadedRowCount < expectedTotal` instead of `this.allData.length < expectedTotal` when `this._isSparse` is true, prevent `loadBatch()` from overwriting optimistically created items or double-counting `_optimisticRowCountDelta`, support unloaded-batch deletes and direct item POST responses, and align `CAPITreeClientDataProvider.create`/`delete`.
- 3. Bump `_requestGeneration` and abort in-flight streams in `CAPIFlatClientDataProvider.setData()`, and add `_requestGeneration`, `_activeUrl`, `_abortController`, and `_bumpRequestGeneration` across `CAPITreeClientDataProvider`.

---

## 3. Acceptance Criteria

- [ ] In `CAPIFlatClientDataProvider.ts` (`hasMore` L247, `loadMore` L267, `_fetchBatched` L465/566, `_streamRemainingBatches` L598), do not treat `this.allData.length >= expectedTotal` as "all batches loaded" when `this._isSparse` is true (or `this.hasMissingBatches()` is true / `this._loadedRowCount < expectedTotal`).
- [ ] Fix `CAPIFlatClientDataProvider.create` (`CAPIFlatClientDataProvider.ts:854-885`) so that: (a) it accepts direct item responses (`{ id, ... }`) or falls back to `item` (matching `update` and `CAPITreeClientDataProvider.create`) instead of forcing `this.refresh(true)` when `'item' in result` is false, and (b) in `onDemand` mode, created items are tracked without colliding with or being overwritten by the final server batch slot `(batchNumber - 1) * batchSize + i` when that batch is later fetched.
- [ ] Fix `_optimisticRowCountDelta` reconciliation in `CAPIFlatClientDataProvider` (`onDataReceived` L168-172 and `loadBatch` L689-693) so that when the server's returned `normBatch.rowCount` already reflects the persisted `POST`/`DELETE` mutation, `_optimisticRowCountDelta` is not double-added or double-subtracted.
- [ ] In `CAPIFlatClientDataProvider.delete` (`CAPIFlatClientDataProvider.ts:911-965`), when deleting items in `onDemand` mode whose IDs belong to unloaded batches (not yet in `this.allData`), still decrement `_expectedRowCount` / `rowCount` and record the deleted IDs so that if that batch is later fetched (e.g. from cache), deleted rows are filtered out.
- [ ] Bring `CAPITreeClientDataProvider.create` and `delete` (`CAPITreeClientDataProvider.ts:560-635`) to parity with `CAPIFlatClientDataProvider` so `this._expectedRowCount` and `this.rowCount` are properly updated in `onDemand` mode instead of setting `this.rowCount = this.allData.length`.
- [ ] Add unit tests for optimistic `create` and `delete` on sparse `onDemand` buffers followed by `loadBatch()`, `hasMore`, and `ensureRangeLoaded` on both `CAPIFlatClientDataProvider` and `CAPITreeClientDataProvider`.
