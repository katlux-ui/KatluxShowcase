# BUG-071: Client Data Providers: Optimistic Mutations Corrupt On-Demand Sparse Buffers, Unvisited Encrypted Rows Evaluate Ciphertext in `decryptedCache`, and Stale Responses Poison State

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Data Integrity & Client Search Failure) |
| **Package** | `@katlux/providers` |
| **Subsystem** | Client Data Providers (`CAPIFlatClientDataProvider`, `CFlatClientDataProvider`) |
| **Affected Files** | `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts`<br>`packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External review of client data providers identified multiple critical failures in sparse array management, encrypted caching, stale response handling, and quadratic computational overhead:

1. **Optimistic Mutations Corrupt On-Demand Sparse Array and `rowCount` (`CAPIFlatClientDataProvider.ts:854-857, 949`)**:
   - In `batchLoad: 'onDemand'`, `this.allData` is a sparse array containing `undefined` holes for unrequested batches (e.g. batch 1 is at `[0..9]`, batch 5 is at `[40..49]`, indices `10..39` are undefined holes).
   - In `delete()` (`L949`):
     ```typescript
     this.allData = this.allData.filter(row => !idsToDelete.has((row as any)[this.idKey]))
     ```
     `Array.prototype.filter` drops all `undefined` elements. The sparse buffer collapses, shifting all subsequent batch offsets (batch 5 items shift to index 10).
   - In `create()` (`L854-857`):
     ```typescript
     this.allData = [...this.allData, newItem]
     this.rowCount = this.allData.length
     ```
     Appending to `this.allData` overwrites `this.rowCount` with the current sparse array length, corrupting `_expectedRowCount` and clobbering server total counts.
2. **`decryptedCache` Evaluates Ciphertext on Unvisited Rows (`CAPIFlatClientDataProvider.ts:57-66`, `CFlatClientDataProvider.ts:487-489`)**:
   - In `CFlatClientDataProvider.ts:487-489`:
     ```typescript
     } else if (this.encryption?.decryptedCache && this.filter && this.filter.active !== false) {
         const normOpts = this._getNormalizeOptions()
         this._activeFilterEvaluator = (row: any) => evaluateFilter(this.filter!, this.getDecryptedRow(row) || row, normOpts)
     ```
   - For rows on pages that the user has not visited yet, `getDecryptedRow(row)` returns `undefined`.
   - The expression falls back to `|| row`, passing the raw encrypted ciphertext (`__encrypted: true`) directly into `evaluateFilter`!
   - Because `decryptedCache` is enabled, warning messages are suppressed. Searches silently fail to match valid records on unvisited pages, only matching records on previously rendered pages.
3. **Stale HTTP Responses Overwrite or Append to New Datasets (`CAPIFlatClientDataProvider.ts:46-101, 584`)**:
   - `this.requestProvider.onDataReceived` (`L46`) lacks request URL verification, generation tracking, or `AbortController` cancellation.
   - If `setAPIUrl` or `refresh` is called while a previous batch request is in flight, the late-arriving response from the old endpoint triggers `onDataReceived`, merging stale records into the new dataset or corrupting `allData`.
4. **Quadratic Ingestion Overhead & Lack of Eviction (`CAPIFlatClientDataProvider.ts:78-96, 461, 616, 707-755`)**:
   - On every incoming batch, the provider reconstructs a new `Set` of all existing IDs (`O(N)`), clones `allData`, and runs full client filter and sort (`O(N log N)`) on the main UI thread. For 1,000 batches of 1,000 rows (1M records), this results in ~10^9 operations blocking the event loop.
   - The default `onDemandFilterPolicy: 'ingestAll'` downloads the entire database in the background before applying any filter or sort.

---

## 2. Root Cause Analysis

### 2.1. Array Filtering on Sparse Arrays
`Array.prototype.filter` is not sparse-safe. Removing elements from a sparse array requires locating the item by ID and replacing it or adjusting specific batch indices without stripping placeholder holes.

### 2.2. Premature Filter Evaluation on Ciphertext
`decryptedCache` is an opportunistic read cache for rendered pages. It cannot be used as an exhaustive client filter evaluator unless rows are either decrypted on-demand or indexed via searchable encryption / blind indexes.

### 2.3. Missing Generation / URL Tagging in Client Data Listener
`onDataReceived` in `CAPIFlatClientDataProvider` did not verify `generation` or `url` against the active provider configuration.

---

## 3. Implementation Requirements

1. **Sparse-Safe Mutations for On-Demand Buffers (`CAPIFlatClientDataProvider.ts`)**:
   - In `delete()`: Locate the target row index in `allData` and remove it or set it to `undefined` without collapsing the array holes.
   - In `create()`: Insert new items into the loaded batch or append to the end of the total virtual range, updating `_expectedRowCount` by `+1` without resetting it to sparse array length.
2. **Encrypted Filter Evaluation Guard (`CFlatClientDataProvider.ts`)**:
   - Do not evaluate filter expressions against raw ciphertext (`|| row`).
   - If a row is not yet in `_decryptedCache`, either decrypt it on demand, use searchable index tokens, or omit unvisited rows with a clear diagnostic warning.
3. **Request Generation & URL Guard in `onDataReceived` (`CAPIFlatClientDataProvider.ts`)**:
   - Track `_requestGeneration` and `_activeUrl` in `CAPIFlatClientDataProvider`.
   - Discard responses in `onDataReceived` if the generation or URL does not match the active state.
4. **Batch Ingestion Optimization**:
   - Avoid quadratic ID set recreation and array copying on every batch; maintain an incremental `Set` of known IDs and debounce filter/sort operations.

---

## 4. Verification & Testing Criteria

- [x] Test on-demand sparse buffer: load batch 1 and batch 5, delete an item from batch 1; verify batch 5 elements retain their correct virtual positions.
- [x] Test encrypted filter with `decryptedCache`: verify filter does not run against raw ciphertext on unvisited rows.
- [x] Test race condition: call `setAPIUrl('url-A')` followed immediately by `setAPIUrl('url-B')`; verify late responses from `url-A` are completely discarded.
- [x] Run full test suite: `npm run ai:test`.

