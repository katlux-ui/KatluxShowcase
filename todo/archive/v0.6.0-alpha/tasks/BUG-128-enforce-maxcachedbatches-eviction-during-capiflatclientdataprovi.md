# [BUG-128] Enforce maxCachedBatches eviction during CAPIFlatClientDataProvider initial streaming

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:34:14.536Z
- **Updated**: 2026-12-13
- **Closed At**: 2026-12-13T17:41:01.004Z

---

## 1. Objective

`CFlatClientDataProvider` invokes `_evictOldestBatchesIfNeeded()` in both its `batchLoad: 'initially'` streaming loop and its `onDemand` loader, and `CAPIFlatClientDataProvider.loadBatch()` invokes it for `onDemand` loads (`CAPIFlatClientDataProvider.ts:693`). However, `CAPIFlatClientDataProvider._streamRemainingBatches()` (`CAPIFlatClientDataProvider.ts:608`, used when `batchLoad: 'initially'`) calls `this.loadedBatches.add(currentPageNumber)` without ever calling `this._evictOldestBatchesIfNeeded(currentPageNumber)`, so `allData` still grows unbounded during API streaming even when `maxCachedBatches` is configured. Note that calling eviction inside `_streamRemainingBatches` also requires tracking cumulative fetched rows/pages independently of retained `_loadedRowCount` (which `_resetIndexTrackers` lowers after eviction) so the loop terminates cleanly instead of re-fetching past the dataset end.

---

## 2. Scope & Requirements

- `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts` — invoke `this._evictOldestBatchesIfNeeded(currentPageNumber)` in `_streamRemainingBatches` and ensure loop termination and `batchProgress` track cumulative fetched count accurately when batches are evicted
- `packages/katlux-providers/tests/DataProvider/CAPIFlatClientDataProvider.batch.spec.ts` — add regression tests covering `maxCachedBatches` eviction during `batchLoad: 'initially'` streaming

---

## 3. Acceptance Criteria

- [x] `CAPIFlatClientDataProvider._streamRemainingBatches` invokes `this._evictOldestBatchesIfNeeded(currentPageNumber)` when `maxCachedBatches` is configured, keeping `loadedBatches.size <= maxCachedBatches` and bounding retained rows in `allData`
- [x] Streaming loop termination and `batchProgress` use cumulative fetched progress rather than solely retained `_loadedRowCount`, so eviction during streaming neither causes infinite re-fetching nor misreports completion progress
- [x] Unit tests verify `CAPIFlatClientDataProvider` with `batchLoad: 'initially'` and `maxCachedBatches` evicts oldest batches, bounds `allData` / `loadedBatches`, and terminates cleanly
- [x] Affected showcase docs, MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`), and `.agents/skills/katlux-providers/**` are verified/updated if needed; `npm run ai:test` and `npm run ai:check` pass
