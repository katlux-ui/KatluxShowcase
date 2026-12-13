### `CTreeClientDataProvider`
Builds and manages reactive trees from flat arrays, extending `CFlatClientDataProvider`.
- **`setData(data: TRow[]): Promise<void> | void`**: Ingests hierarchical items. When `batchSize` is set to a number, ingests nodes in sequential batches, displaying the initial batch immediately and incrementally updating hierarchical structures in the background while yielding to the event loop and preserving user-collapsed/expanded node state when `expandedByDefault` is enabled. Encrypts sensitive fields eagerly while preserving structural keys (`idKey`, `parentKey`) in plaintext.
- **`setDataChunked(data: TRow[], options?: ISetDataChunkedOptions)`**: Non-blocking chunked ingestion for large trees.
- **Constructor Options (`ITreeDataProviderOptions`)**:
| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `idKey` | `string` | `'id'` | Unique identifier field |
| `parentKey` | `string` | `'parentId'`| Parent reference field |
| `expandedByDefault`| `boolean` | `false` | Initial node state |
| `paginateBy` | `string` | `'all'` | `'all'` (flat) or `'root'` (hierarchical) |
| `encryption` | `IProviderEncryptionOptions` | `undefined` | AES-GCM or custom cipher encryption configuration |
- **`setFilter(filter: IDataFilter | null)`**: Applies a structured filter across tree nodes client-side. When `decryptedCache: true` or `searchIndex: true`, matches on encrypted fields and automatically expands parent ancestors of matching child nodes. When filtering without either support, logs an informative warning and never matches raw `[object Object]` envelopes. Resets to page 1.
- **`filter`**: `Ref<IDataFilter | null>` - The currently active filter configuration.
- **Protected Extension Hooks (Subclassing Only)**:
  - `protected _assignAllData(data: TRow[], preserveDecryptedCache?: boolean): void`: Replaces `allData`, updates `_knownIds`, and invalidates cached static tree structures.
  - `protected _applyTreeData(rows: TRow[], preserveDecryptedCache?: boolean): void`: Invalidates static tree caches, assigns rows, and reconciles `expandedNodes` while preserving user-collapsed nodes.
  - `protected _appendUniqueTreeRows(rows: TRow[]): boolean`: Appends unique rows in-place using `_knownIds` and updates the cached static tree in $O(\text{chunk})$ time.
  - `protected _setDataBatchedTree(data: TRow[]): Promise<void>` / `protected _setDataEncrypted(data: TRow[]): Promise<void>`: Internal progressive hierarchical batching and eager tree encryption pipelines.
  - `protected _executeLoadPageDataSync(): void` / `protected _executeLoadPageData(): Promise<void>`: Core synchronous and async/encrypted tree filtering, sorting, and pagination pipelines.
