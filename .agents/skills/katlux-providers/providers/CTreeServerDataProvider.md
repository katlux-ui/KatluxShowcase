### `CTreeServerDataProvider`
Hierarchical equivalent of `CFlatServerDataProvider`.
- **Purpose**: Tree-based server-side data provider delegating hierarchical data retrieval to a custom async handler function.
- **Tree Persistence**: Automatically syncs `expandedNodes` with the server via the handler.
- **Handler Signature**: `(page, size, filter, sort, treeParams, options?) => Promise<IDataResult>`
- **Full-Dataset (`fetchAll`) & Unpaginated Cache**:
  - `fetchAll(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<TRow[]>` requests `pageSize: 0` with `sideChannel: true` without mutating `pageData` or `currentPage`, populates `allData` and `unpaginatedData`, and calls `notify()` so full-dataset consumers (such as charts) receive all visible rows.
  - Captures query signature and monotonic request ID before awaiting; stale or aborted responses are discarded.
  - Unpaginated cache is automatically invalidated on `refresh()`, `refresh(true)`, filter/sort updates, `setEncryption()`/`clearEncryption()`, `setPageDataHandler()`, and expand/collapse mutations (`toggleNode`, `expand`, `collapse`, `collapseAll`).
