# [BUG-064] Concurrent On-Demand Batch Loading (`batchLoad: 'onDemand'`) Corrupts and Overwrites `allData` due to Single `_currentOnDemandBatch` Field

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical)`
- **Package**: `@katlux/providers`, `@katlux/toolkit`
- **Created**: `2026-11-11`
- **Related Files**:
  - `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts` (`L20`, `L67-L92`, `L574`, `L645`)
  - `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts` (`L441`)

---

## 1. Summary & Context

In `CAPIFlatClientDataProvider`, which batch is currently being fetched during `batchLoad: 'onDemand'` is tracked in a single mutable instance property:

```typescript
protected _currentOnDemandBatch?: number
```

Meanwhile, `useVirtualDataset.ts` (`L441`) triggers `dp.ensureRangeLoaded(start, end)` on every scroll event without awaiting prior ranges. When a user scrolls across multiple batch boundaries while network requests are in flight (for example, Batch 2 and Batch 6 are in flight concurrently):

1. `loadBatch(2)` sets `this._currentOnDemandBatch = 2` and starts its request.
2. `loadBatch(6)` immediately overwrites `this._currentOnDemandBatch = 6` and starts its request.
3. When Batch 2's response arrives first, the `requestProvider.onDataReceived` listener (`L67-L74`) reads `this._currentOnDemandBatch` (which is now `6`!) and splices Batch 2's rows into **Batch 6's offset** (`(6 - 1) * batchSize`).
4. Batch 2's `finally` block (`L645`) executes `this._currentOnDemandBatch = undefined`.
5. When Batch 6's response subsequently arrives, `this._currentOnDemandBatch` is `undefined`, so `onDataReceived` falls through to the `else` branch (`L90-L91`):
   ```typescript
   this.allData = processed
   ```
   **This wipes out the entire sparse `allData` array and replaces it with only Batch 6's rows.**
6. Because `this.loadedBatches` already recorded the earlier batches as loaded (`L611`), the wiped batches are permanently lost and never fetched again.

---

## 2. Proposed Fix

1. **Remove `_currentOnDemandBatch` Instance State**:
   - Do not use a shared scalar instance field to communicate the batch number between `loadBatch(batchNumber)` and the global `requestProvider.onDataReceived` callback.
2. **Place Batch Rows Using Request-Scoped Context**:
   - Either suppress `onDataReceived` dataset replacement while `this.batchLoad === 'onDemand'` and perform row encryption/indexing + `this.allData.splice(targetIndex, ...)` directly inside `loadBatch(batchNumber)` where `batchNumber` is captured in the function closure, **or** pass request-scoped metadata through `registerRequest` so each response knows its exact `batchNumber`.
3. **Maintain `_inFlightBatches` Guard**:
   - Ensure `isBatchLoading` and `onDataReceived` never fall into `this.allData = processed` during on-demand batch fetches.

---

## 3. Acceptance Criteria

- [x] Remove `_currentOnDemandBatch` from `CAPIFlatClientDataProvider`.
- [x] When Batch 2 and Batch 6 are requested concurrently and resolve in either order (2 then 6, or 6 then 2), Batch 2's rows are placed at `(2 - 1) * batchSize`, Batch 6's rows are placed at `(6 - 1) * batchSize`, and Batch 1's rows remain intact.
- [x] Add a unit test simulating concurrent out-of-order and in-order resolution of multiple distinct batches (`loadBatch(2)` and `loadBatch(6)` in flight simultaneously) verifying zero data loss or offset corruption.

