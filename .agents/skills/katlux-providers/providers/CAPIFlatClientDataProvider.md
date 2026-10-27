### `CAPIFlatClientDataProvider` / `CAPITreeClientDataProvider`
Specialized versions that fetch a dataset **once** from an API and then manage it locally as flat or tree data.
- **Purpose**: Ideal for datasets that need local filtering/sorting after an initial fetch.
- **Batch Ingestion (`batchSize: number | false`)**:
  - When `batchSize: false` (default), fetches the entire dataset in a single request (`pageSize: 0` or standard endpoint).
  - When `batchSize: number` (e.g. `50`), fetches data sequentially using standard server-side pagination query parameters (`pageNumber: 1, 2, ...`, `pageSize: batchSize`), expecting standard `IDataResult<TRow>` (`{ rowCount: number, rows: TRow[] }`).
  - **Fast UI Readiness**: Batch 1 is displayed immediately (`loading` turns `false`), allowing immediate user interaction.
  - **Background Ingestion**: Remaining batches stream sequentially in the background while `isBatchLoading` is `true`. Each batch accumulates into `allData`, updates `batchProgress`, and triggers `onBatchLoaded(event)`.
  - **Generation Tracking**: Switching URLs via `setAPIUrl()` or triggering `refresh()` increments the generation token, immediately aborting any active background batch stream to prevent race conditions or stale data contamination.
- **Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `setAPIUrl(url)` | `string` | Sets endpoint and triggers initial fetch |
| `refresh(hardRefresh?)`| `boolean` | Manually refetch the entire dataset. Cache will only be overridden if `hardRefresh` parameter is true. |
| `setFilter(filter)` | `IDataFilter \| null` | Applies a structured filter to the locally cached dataset. Filtering runs client-side via `useFilterLogic()`. Resets to page 1. |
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

---

## 3.4. Server-Side Data Providers (API)
