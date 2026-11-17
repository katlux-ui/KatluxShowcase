# BUG-070: Data Providers: Active Filter Breaks Background Batch Streaming & `loadMore`, `fetchAll` Table Overwrite & Race Condition

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Data Streaming & View State Corruption) |
| **Package** | `@katlux/providers` |
| **Subsystem** | Data Providers (`CAPIFlatClientDataProvider`, `CFlatClientDataProvider`, `CAPIFlatServerDataProvider`, `CFlatServerDataProvider`) |
| **Affected Files** | `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts`<br>`packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`<br>`packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts`<br>`packages/katlux-providers/services/DataProvider/CFlatServerDataProvider.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

Audit of `@katlux/providers` streaming and server data layer revealed critical control-flow and state clobbering bugs:

1. **Active Filter Prematurely Aborts Background Batch Streaming & `loadMore` (`CAPIFlatClientDataProvider.ts:127, 459, 492-496`, `CFlatClientDataProvider.ts:383`)**:
   - In `CFlatClientDataProvider.ts:383`, applying a filter sets `this.rowCount = this.filteredData.length` (e.g. 5 filtered records out of the initial 10-row batch).
   - In `CAPIFlatClientDataProvider.ts:459` and `L495`:
     ```typescript
     // L459:
     if (this.allData.length >= this.rowCount || batch1Rows.length < batchSize || this.batchLoad === 'onDemand') { ... return }
     // L495:
     while (this._isAccumulating && batchGen === this._batchGeneration && this.allData.length < this.rowCount)
     ```
   - Because `this.allData.length` (10) is already `>= this.rowCount` (5), background streaming halts immediately after batch 1, reporting 100% progress even though hundreds of batches remain uningested on the server.
   - Similarly, in `loadMore()` (`L127`), `if (this.allData.length >= this.rowCount)` immediately exits without fetching the next batch.
2. **`fetchAll()` on Server Provider Overwrites Active Table Page Data & Races with Page Requests (`CAPIFlatServerDataProvider.ts:25-60, 104, 127`, `CFlatServerDataProvider.ts:231-250`)**:
   - When `fetchAll()` is called on a server data provider (e.g. to populate a summary chart or export dataset):
     1. It calls `pageDataHandler(1, 0, ...)`.
     2. `CAPIFlatServerDataProvider` increments `this._requestGeneration` (`L104`).
     3. Any normal paginated table page request currently in flight is invalidated (`generation !== this._requestGeneration`), returning `{ rows: [], rowCount: 0 }` (`L127`) and leaving the table empty.
     4. Worse, when the `fetchAll()` response returns, `this.requestProvider.onDataReceived` sets `this.pageData = rows` (`L52, L55`), overwriting the paginated table view with the entire unpaginated database table.

---

## 2. Root Cause Analysis

### 2.1. Conflation of Filtered Row Count and Expected Total Dataset Size
`this.rowCount` is mutated by client-side filtering to reflect the visible match count. The batch streaming loop and `loadMore()` must compare against `this._expectedRowCount` (the total records reported by the server API), not the filtered `this.rowCount`.

### 2.2. Shared Request Stream & Generation Counter for Side-Channel `fetchAll`
`fetchAll()` uses the provider's primary `requestProvider` and increments the shared `_requestGeneration`, and its response triggers `onDataReceived` which directly assigns `this.pageData`. Side-channel fetch operations must bypass the table view's `pageData` and generation tracking.

---

## 3. Implementation Requirements

1. **Decouple Ingestion Bounds from Filtered `rowCount` (`CAPIFlatClientDataProvider.ts`)**:
   - In `loadMore()` and `_streamRemainingBatches`, compare `this.allData.length` against `this._expectedRowCount ?? this.rowCount`.
   - Ensure background batch ingestion continues streaming until all server batches are received, irrespective of active client-side filters.
2. **Isolate `fetchAll()` from Paginated Table State (`CAPIFlatServerDataProvider.ts`, `CFlatServerDataProvider.ts`)**:
   - Provide a separate request execution path or flag for `fetchAll` that:
     - Does not increment `_requestGeneration`.
     - Does not overwrite `this.pageData`.
     - Returns the unpaginated array cleanly to the caller without mutating active table pagination.

---

## 4. Verification & Testing Criteria

- [x] Test client batch streaming with an active filter: verify that background streaming ingests all batches (1 through N) and updates `filteredData` reactively as batches arrive.
- [x] Test `loadMore()` with active filter: verify calling `loadMore()` fetches subsequent batches when total server records exceed `allData.length`.
- [x] Test `fetchAll()` on `CAPIFlatServerDataProvider`: verify `fetchAll()` returns all rows for a chart without modifying `pageData` or discarding an in-flight table page request.
- [x] Run full test suite: `npm run ai:test`.

