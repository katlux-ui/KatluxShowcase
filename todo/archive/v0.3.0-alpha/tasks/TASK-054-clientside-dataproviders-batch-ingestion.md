# [TASK-054] Client-Side DataProviders: Sequential Batch Ingestion via Standard Pagination Protocol

- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CFlatClientDataProvider`, `CAPIFlatClientDataProvider`, `CTreeClientDataProvider`, `CAPITreeClientDataProvider`
- **Assignee**: Completed
- **Completed At**: 2026-10-26

---

## Description

Implement client-side data provider batch ingestion using `batchSize: number | false` (defaulting to `false`).

When building responsive applications with large datasets, fetching or processing thousands of records at once causes high network latency, large memory allocations, and UI thread freezes. Furthermore, requiring dedicated "batching" or "chunking" API endpoints fragments server architecture.

By aligning client-side API batching with Katlux's standard server-side pagination protocol (`pageNumber: number` and `pageSize: number`), backend endpoints implement a single, unified pagination contract for both server-side pagination and client-side background hydration.

When `batchSize` is a positive number, the client provider fetches or processes Batch 1 immediately so that the UI (`KDatatable`, tree views) displays the first page with zero perceived latency. The provider then sequentially streams the remaining batches in the background until the entire dataset is ingested into `allData`.

---

## Acceptance Criteria

### 1. Options & State Typing (`packages/katlux-providers/services/types.ts`)
- [x] Add `batchSize?: number | false` to `IDataProviderOptions` (default `false`).
- [x] Add `batchLoad?: 'initially' | 'onDemand'` to `IDataProviderOptions` (default `'initially'`).
- [x] Add batch telemetry to provider state / instance:
  - `isBatchLoading: boolean` (indicates whether background batches are currently streaming)
  - `batchProgress?: { loadedRows: number; totalRows: number; batchIndex: number; totalBatches: number }` (progress details)
  - `onBatchLoaded?: (event: IBatchLoadedEvent<TRow>) => void`

### 2. Standard Server Protocol Mimicry in API Client Providers (`CAPIFlatClientDataProvider`, `CAPITreeClientDataProvider`)
- [x] **Unpaginated Fallback (`batchSize === false`)**:
  - Preserve exact existing behavior: request `apiUrl` without pagination parameters to fetch the whole dataset in one call.
- [x] **Sequential HTTP Batch Ingestion (`batchSize: number`)**:
  - **Batch 1 (Immediate Render)**:
    - Query `apiUrl` with standard pagination query parameters: `{ pageNumber: 1, pageSize: batchSize }`.
    - Server responds with standard `IDataResult<TRow>`: `{ rowCount: number, rows: TRow[] }`.
    - Immediately ingest Batch 1 rows into `allData`, set `rowCount = result.rowCount ?? rows.length`, invoke `loadPageData()`, and render the active page immediately.
    - Set `initialLoad = false`, `loading = false`, `isBatchLoading = (rows.length < rowCount)`.
  - **Sequential Background Hydration**:
    - If `batchLoad !== 'onDemand'`, sequentially loop through subsequent pages (`pageNumber = 2, 3, ...`) with `pageSize = batchSize`.
    - Fetch each batch via `requestProvider.registerRequest(...)`.
    - Decrypt/index new batch rows incrementally if encryption is configured.
    - Append/merge new rows into `allData` (respecting `idKey` deduplication if present).
    - Update `rowCount` and trigger UI / reference map refresh (`_filterDirty = true`, `_sortDirty = true`, `notify()`).
    - Stop streaming when `pageNumber * batchSize >= rowCount`, when `rows.length === 0`, or when `rows.length < batchSize`.
  - **Generation Token & Race Condition Guards**:
    - Maintain `_batchGeneration: number` counter.
    - Invalidate and terminate any running sequential batch loop immediately if `refresh()`, `setAPIUrl()`, `setFilter()`, or `clear()` is triggered.

### 3. Progressive In-Memory Chunking in Normal Client Providers (`CFlatClientDataProvider`, `CTreeClientDataProvider`)
- [x] When `batchSize: number` is configured on non-API in-memory providers:
  - Calling `setData(data: TRow[])` with a large in-memory array divides `data` into slices of size `batchSize`.
  - Batch 1 is assigned immediately and rendered without delay.
  - Remaining slices are ingested sequentially across microtask/macrotask turns (`await new Promise(r => setTimeout(r, 0))`), preventing browser main thread jank during large array ingestion.

### 4. Tree Client Provider Adaptation (`CAPITreeClientDataProvider`, `CTreeClientDataProvider`)
- [x] Ingest tree nodes incrementally across batches.
- [x] Update static tree node cache and parent-child indices as batches arrive without breaking existing expanded nodes.
- [x] Gracefully handle parent-child resolution when ancestor nodes arrive in different batches.

### 5. Automated Unit Tests (`packages/katlux-providers/services/DataProvider/`)
- [x] `CAPIFlatClientDataProvider.batch.spec.ts`:
  - Verify `batchSize: false` performs single unpaginated request.
  - Verify `batchSize: 50` on a 250-row endpoint queries `pageNumber: 1` through `5` sequentially.
  - Verify Batch 1 renders immediately before Batch 2-5 complete.
  - Verify abort / generation counter stops stale batch loop on URL change or refresh.
- [x] `CFlatClientDataProvider.batch.spec.ts`:
  - Verify in-memory `setData()` with `batchSize` yields to event loop and progressively completes.
- [x] `CAPITreeClientDataProvider.batch.spec.ts`:
  - Verify tree nodes delivered across multiple batches construct correct hierarchical tree structure.
- [x] `CTreeClientDataProvider.batch.spec.ts`:
  - Verify in-memory hierarchical chunked ingestion yields and constructs tree structure properly.

---

## Verification
- Unit test suite: `pnpm test services/DataProvider/*.batch.spec.ts`
- Showcase demo / integration test with mock server endpoint
