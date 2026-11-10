# [TASK-055] Client-Side DataProviders: On-Demand Batch Loading Strategy (`batchLoad: "onDemand"`)

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` / `CAPIFlatClientDataProvider`, `CAPITreeClientDataProvider`
- **Related Task**: `[TASK-054]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-054-clientside-dataproviders-batch-ingestion.md)
- **Assignee**: Unassigned

---

## Description

Add on-demand batch loading strategy (`batchLoad: 'onDemand'`) for client-side API data providers (`CAPIFlatClientDataProvider` and `CAPITreeClientDataProvider`).

In [TASK-054](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-054-clientside-dataproviders-batch-ingestion.md), `batchLoad: 'initially'` sequentially streams all remaining batches in the background until the full dataset is loaded in memory.

While `"initially"` is ideal for small-to-medium datasets (e.g., 500-5,000 records) where full client-side search/sort is needed, very large datasets (10,000+ records) may waste bandwidth and battery if the user only inspects the first few pages.

`batchLoad: 'onDemand'` defers fetching batches until user interaction (pagination navigation or virtual scroll viewport shifts) requires records outside the currently loaded batches in `allData`.

---

## Acceptance Criteria

### 1. Configuration & Sparse Buffer Management
- [x] Support `batchLoad: 'onDemand'` in conjunction with `batchSize: number`.
- [x] Maintain a loaded batch registry (e.g. `loadedBatches: Set<number>`) or sparse data index.
- [x] On initial fetch:
  - Query `pageNumber: 1, pageSize: batchSize`.
  - Set `rowCount` from `result.rowCount`.
  - Record batch `1` as loaded.
  - Do **not** spawn sequential background requests for batches `2..N`.

### 2. Viewport & Pagination Triggers
- [x] **Pagination Navigation (`setCurrentPage(targetPage)`)**:
  - Compute record index range: `[startIndex, endIndex] = [(page - 1) * pageSize, page * pageSize]`.
  - Determine which batch(es) cover this range: `batchNumber = Math.floor(startIndex / batchSize) + 1`.
  - If `!loadedBatches.has(batchNumber)`, initiate an on-demand request for that batch and await/splice records into `allData`.
- [x] **Virtual Scrolling**:
  - When virtual scroll viewport reaches offsets with missing indices in `allData`, lazily fetch the required batch range.

### 3. Filter & Sort Invalidation Strategy
- [x] When a client-side filter or sort is applied while only a subset of batches are loaded:
  - Provide a deterministic policy: either trigger full background ingestion before sorting/filtering, or issue a warning / transition to server-side query mode.

### 4. Unit Tests & Documentation
- [x] Verify `batchLoad: 'onDemand'` only requests `pageNumber: 1` initially.
- [x] Verify navigating to `page 4` triggers request for `pageNumber: 2` (or corresponding batch) on demand.
- [x] Update `katlux-providers` skill docs.

---

## Verification
- Unit test suite: `pnpm test services/DataProvider/*.ondemand.spec.ts`
