### `CTreeServerDataProvider`
Hierarchical equivalent of `CFlatServerDataProvider`.
- **Purpose**: Tree-based server-side data provider delegating hierarchical data retrieval to a custom async handler function.
- **Tree Persistence**: Automatically syncs `expandedNodes` with the server via the handler.
- **Handler Signature**: `(page, size, filter, sort, treeParams, options?) => Promise<IDataResult>`
- **Full-Dataset (`fetchAll`) & Unpaginated Cache**:
  - `fetchAll(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<TRow[]>` requests `pageSize: 0` with `sideChannel: true` without mutating `pageData`, `currentPage`, `pageSize`, or `rowCount`, populates `allData` and `unpaginatedData`, and calls `notify()` so full-dataset consumers (such as charts) receive all visible rows.
  - Captures query signature and monotonic request ID before awaiting; stale or aborted responses are discarded.
  - Unpaginated cache is automatically invalidated on `refresh()`, `refresh(true)`, filter/sort updates, `setEncryption()`/`clearEncryption()`, `setPageDataHandler()`, and expand/collapse mutations (`toggleNode`, `expand`, `collapse`, `collapseAll`).
- **Bounded Encrypted Candidate Refills & Approximate Totals**:
  - Paginated encrypted candidate verification is bounded by `maxCandidateRefillPages` (default: `3`, hard cap: `20`) and prefetches follow-up refill pages concurrently once `serverRowCount` is known up to `candidateRefillConcurrency` (default: `2`, hard cap: `10`; set to `1` for strictly sequential refills), committing strictly in ascending page order with atomic wave rollback on error or abort, and exposing upper-bound total semantics via `isRowCountApproximate` and `rowCountMeta` until the candidate stream is exhausted. `fetchAll()` scans beyond the per-page refill cap using the same bounded wave concurrency up to `MAX_FETCH_ALL_CANDIDATE_PAGES = 100` server pages and forwards `AbortSignal`.
  - **Negated-Search Cost Model**: Negated trigram/range-bucket filters fall back to match-all Stage-1 queries verified client-side (`≈ pageSize / p` rows scanned per page, short pages when capped, approximate `rowCount`, deep-page limits; `candidateRefillConcurrency` lowers latency, not rows scanned). Negated blind-index equality (`!=`/`ne`/`nin` with `Array`/`Set` on `*_bidx`) remains exact server-side `NotIn` (aside from `null` or sub-`minSearchLength` inputs). Mitigate by pairing with positive server-evaluable `AND` clauses, implementing keyset pagination in the handler for large trees, avoiding common-term negation, and keeping `decryptOnSSR: false`. See [encryption-searchable.md](encryption-searchable.md) (Section 2.3).
- **Protected Extension Hooks (Subclassing Only)**:
  - `protected _invalidateUnpaginatedData(): void`: Clears cached `fetchAll()` unpaginated tree results and increments the internal fetch request ID.
  - `protected _invalidateRangeCache(): void`: Clears side-channel virtual scroll `_rangeCache`, in-flight range promises, and unpaginated cache.
  - `protected _invalidateVerifiedStream(): void`: Resets the post-verified tree candidate stream used for encrypted server-side filtering.
  - `protected onFilterUpdated(): void` / `protected onSortUpdated(): void`: Overrides `ADataProvider` hooks to automatically invalidate unpaginated tree cache on filter/sort changes.
