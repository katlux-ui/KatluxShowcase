### `CAPIFlatClientDataProvider` / `CAPITreeClientDataProvider`
Specialized versions that fetch a dataset **once** from an API and then manage it locally as flat or tree data.
- **Purpose**: Ideal for datasets that need local filtering/sorting after an initial fetch.
- **Batch Ingestion (`batchSize: number | false`)**:
  - When `batchSize: false` (default), fetches the entire dataset in a single request (`pageSize: 0` or standard endpoint).
  - When `batchSize: number` (e.g. `50`), fetches data using standard server-side pagination query parameters (`pageNumber: 1, 2, ...`, `pageSize: batchSize`), expecting standard `IDataResult<TRow>` (`{ rowCount: number, rows: TRow[] }`).
  - **Fast UI Readiness**: Batch 1 is displayed immediately (`loading` turns `false`), allowing immediate user interaction.
  - **Batch Loading Strategies (`batchLoad`)**:
    - `'initially'` (default): Sequentially streams remaining batches in the background while `isBatchLoading` is `true`. Each batch appends into a fresh `allData` array reference (ensuring `shallowRef` consumers like charts re-render per chunk), enforces `maxCachedBatches` eviction when configured, updates cumulative `batchProgress`, and triggers `onBatchLoaded(event)`.
    - `'onDemand'`: Loads only Batch 1 on initial fetch, setting `rowCount` from `result.rowCount` and registering batch 1 in `loadedBatches`. Defers subsequent batch requests until user interaction requires records outside loaded memory (pagination navigation, virtual scroll viewport shifts, or explicit calls to `loadBatch` / `ensureRangeLoaded`).
  - **Bounded Cache Eviction (`maxCachedBatches`)**:
    - When `maxCachedBatches` is a positive integer, both `'initially'` streaming and `'onDemand'` loading evict the oldest batches from `loadedBatches` and clear their slots in `allData` whenever `loadedBatches.size > maxCachedBatches`. During `'initially'` streaming, loop termination and `batchProgress` track cumulative fetched records rather than solely retained rows in `allData`.
  - **On-Demand Buffer Management**:
    - `loadedBatches: Set<number>`: Registry tracking all currently ingested batch indices.
    - Splicing: On-demand batches are spliced directly into `allData` at `(batchNumber - 1) * batchSize`, maintaining an efficient sparse data buffer.
    - Viewport & Pagination Triggers: Navigating to page $P$ via `setCurrentPage(P)` computes record range $[(P - 1) \cdot \text{pageSize}, P \cdot \text{pageSize}]$ and lazily queries any missing batches covering that range.
    - Virtual Scrolling: Window shifts invoke `ensureRangeLoaded(startIndex, endIndex)` to lazily fetch missing batch ranges.
    - In-Flight Deduplication: Simultaneous requests for the same batch are deduplicated into a shared single Promise.
  - **Filter & Sort Invalidation Strategy (`onDemandFilterPolicy`)**:
    - `'ingestAll'` (default): When a client-side filter or sort is applied while only a subset of batches are loaded, automatically streams all remaining batches in the background to guarantee 100% accurate client-side evaluation across the full dataset.
    - `'warnOnly'`: Issues a development warning and sorts/filters only the records currently in memory without issuing remote requests.
  - **Generation Tracking**: Switching URLs via `setAPIUrl()` or triggering `refresh()` increments the generation token, immediately aborting any active background batch stream to prevent race conditions or stale data contamination.
- **Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `setAPIUrl(url)` | `string` | Sets endpoint and triggers initial fetch |
| `refresh(hardRefresh?)`| `boolean` | Manually refetch the entire dataset. Cache will only be overridden if `hardRefresh` parameter is true. Resets batch registry. |
| `loadBatch(batchNumber)` | `number` | On-demand fetch of a specific batch index; splices into `allData`. |
| `ensureRangeLoaded(start, end)` | `number, number` | Ensures all batches covering index range `[start, end)` are loaded. |
| `loadRange(start, end)` | `number, number` | Alias for `ensureRangeLoaded`. |
| `ingestAllBatches()` | None | Sequentially fetches all missing on-demand batches. |
| `setCurrentPage(page)` | `number` | Navigates to page, fetching missing on-demand batches if required before page slice render. |
| `setFilter(filter, immediate?)` | `IDataFilter \| null, boolean?` | Applies a structured filter. When in on-demand mode with unloaded batches, executes `onDemandFilterPolicy`. |
| `setSortList(sortList, immediate?)` | `IDataSort[], boolean?` | Applies client-side sorting. When in on-demand mode with unloaded batches, executes `onDemandFilterPolicy`. |
| `create(item)` | `TRow` | POST to API and update local state |
| `update(item)` | `TRow` | PUT to API and update local item |
| `delete(items)` | `TRow[]` | DELETE from API and remove locally |
- **`filter`**: `Ref<IDataFilter | null>` - The currently active filter configuration.

### Tree-Specific methods (Client Providers)
Available on `CTreeClientDataProvider` and `CAPITreeClientDataProvider`:
| Method | Params | Description |
| --- | --- | --- |
| `toggleNode(id)` | `string\|number` | Toggles node expansion |
| `expandAll()` | None | Expands all branch nodes |
| `collapseAll()` | None | Collapses the entire tree |
| `getNode(id)` | `string\|number` | Returns `ITreeNode` wrapper |
| `getChildren(id)`| `string\|number` | Returns child `ITreeNode` array |
| `isExpanded(id)` | `string\|number` | Returns current expansion state |

#### Protected Extension Hooks (Subclassing Only)
- **`CAPIFlatClientDataProvider`**: `protected _getApiUrl()`, `protected _assignAllData(data, preserveDecryptedCache?)`, `protected _extractRowId(row)`, `protected _resetIndexTrackers(rows?)`, `protected _evictOldestBatchesIfNeeded(activeBatch?)`, `protected _bumpRequestGeneration(nextUrl?)`, `protected _processIncomingRows(incomingRows, isStale)`, `protected _placeBatchRowsAt(processed, targetIndex)`, `protected _scheduleStreamRefresh(reqGen)`, `protected _clearStreamRefreshTimer()`.
- **`CAPITreeClientDataProvider`**: `protected _getApiUrl()`, `protected _bumpRequestGeneration(nextUrl?)`, `protected _processIncomingTreeRows(incomingRows, isStale)`, `protected _mergeTreeRows(rows)`, `protected _scheduleStreamRefresh(reqGen)`, `protected _clearStreamRefreshTimer()`.

---

## 3.4. Server-Side Data Providers (API)
