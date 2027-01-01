### `CFlatServerDataProvider`
Handler-based server-side flat data provider that delegates pagination, filtering, and sorting to a custom async handler function.
- **Purpose**: Use when API requests require custom logic, GraphQL queries, non-standard endpoints, or multi-source data aggregation where standard REST URL conventions don't apply.
- **Constructor Options (`IDataProviderOptions`)**:
| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `pageSize` | `number` | `10` | Default items per page |
| `currentPage` | `number` | `1` | Initial page number (1-based) |
| `filter` | `IDataFilter \| null` | `null` | Initial filter structure |
| `sortList` | `IDataSort[]` | `[]` | Initial sorting rules |
| `SSR` | `boolean` | `false` | Enable Nuxt SSR hydration via `getAsyncData` |
| `deduplicate` | `boolean` | `true` | Prevent duplicate concurrent fetches |
| `maxCandidateRefillPages` | `number` | `3` | Bounded maximum of server page fetches per page load or range fill during encrypted candidate verification (hard cap: `20`) |
| `candidateRefillConcurrency` | `number` | `2` | Maximum concurrent candidate-verification refill requests issued per wave once `serverRowCount` is known (hard cap: `10`; set to `1` for strictly sequential refills) |

- **Reactive Properties**:
| Property | Type | Description |
| --- | --- | --- |
| `pageData` | `Ref<TRow[]>` | Current page slice of records |
| `unpaginatedData` | `TRow[] \| null` | Cached unpaginated rows from `fetchAll()` matching the active query signature (`null` when invalidated) |
| `allData` | `TRow[]` | Returns `unpaginatedData` when valid for the active query signature, otherwise current page rows |
| `rowCount` | `Ref<number>` | Total matching record count returned by the handler (upper-bound approximation while encrypted candidate verification has unverified server pages) |
| `isRowCountApproximate` | `boolean` | `true` while encrypted candidate verification has unverified server pages remaining; `false` when exact or stream exhausted |
| `rowCountMeta` | `IRowCountMeta` | Structured accuracy bounds (`accuracy`, `verifiedCount`, `upperBound`, `hasMore`, `refillCapped`, `refillPagesFetched`) |
| `loading` | `Ref<boolean>` | Reactive fetching indicator |
| `currentPage` | `Ref<number>` | Current page index (triggers reload when modified) |
| `pageSize` | `Ref<number>` | Page size (triggers reload when modified) |
| `contextKey` | `Ref<string>` | Stable key used for Nuxt SSR hydration caching |

- **Methods**:
| Method | Parameters | Description |
| --- | --- | --- |
| `setContextKey(key)` | `string` | Sets a stable unique key for Nuxt SSR hydration |
| `setPageDataHandler(handler)` | `TPageDataHandler` | Sets the async fetching function and triggers initial load |
| `loadPageData(opts?)` | `{ disableCache?: boolean; page?: number }` | Triggers the registered handler |
| `fetchAll(opts?)` | `{ disableCache?: boolean; signal?: AbortSignal }` | Fetches unpaginated dataset (`pageSize: 0`, `sideChannel: true`) into `unpaginatedData`/`allData` without mutating `pageData`, `currentPage`, `pageSize`, or `rowCount`. Captures query signature before awaiting, discards stale or aborted responses, and invalidates on filter/sort updates, `refresh()`, `setEncryption()`/`clearEncryption()`, `setPageDataHandler()`, and mutations |
| `refresh(hardRefresh?)` | `boolean` | Re-runs the handler; overrides cache if `hardRefresh = true` |
| `setFilter(filter)` | `IDataFilter \| null` | Updates active filter criteria and resets to page 1 |
| `setSortList(sorts)` | `IDataSort[]` | Updates sort order and resets to page 1 |
| `batchUpdates(fn)` | `() => R` | Inherited from `ADataProvider`. Groups multiple mutations or state changes so `notify()` fires once. |

- **Encrypted Candidate-Verification Pagination & Approximate Totals**:
  - When a server filter can return candidate supersets (trigram substring search, range buckets, or short/negated queries), `CFlatServerDataProvider` decrypts and verifies candidates client-side and refills under-filled pages in bounded parallel waves up to `maxCandidateRefillPages` total pages per fill (default: `3`, hard cap: `20`; SSR hydration counts the initial hydrated page against this budget). The first cold-start request fetches a single page to discover `serverRowCount`; subsequent refill pages run concurrently up to `candidateRefillConcurrency` (default: `2`, hard cap: `10`; set to `1` for strictly sequential refills), committing strictly in ascending page order and atomically rolling back a failing or aborted wave so results, ordering, discarded counts, and metadata match sequential fetching. Contiguous already-settled surplus pages are retained on the active verified stream for subsequent navigation and evicted on invalidation, `refresh()`, or `disableCache: true`.
  - Because exact totals across all pages cannot be known in searchable encryption without decrypting every candidate row, `rowCount` represents a monotonically tightening upper bound (`serverCandidateCount - discardedCount`) while unverified server pages remain. Check `isRowCountApproximate` and `rowCountMeta` (`accuracy`, `verifiedCount`, `upperBound`, `hasMore`, `refillCapped`, `refillPagesFetched`) to distinguish upper-bound estimates from exact totals once the stream is exhausted.
  - **Negated-Search Cost Model**: Negated trigram/range-bucket filters (`not`, `nor`/`nand` with approximate leaves, scalar `nin`/`notin` substring inputs, negated ranges, unbounded bucket-only `!=`/`nin`) rewrite to a match-all Stage-1 filter (zero query-term leakage) and scan `≈ pageSize / p` rows per page (independent of table size; rare 1% term at `pageSize = 50` scans ~51 rows, very common 95% term needs ~1,000 rows → short pages at default `3`, deep-page jumps unavailable/approximate). `candidateRefillConcurrency` lowers latency (fewer sequential round trips), **not** rows scanned. `fetchAll()` sends a single unpaginated `pageSize: 0` request (enforce backend row caps for huge tables). Negated blind-index equality (`!=`/`ne`/`nin` with `Array`/`Set` on `*_bidx`) stays exact server-side `NotIn` (aside from `null` or sub-`minSearchLength` inputs). Mitigate by adding positive server-evaluable `AND` clauses, using keyset pagination inside `setPageDataHandler`, avoiding common-term negation, and keeping `decryptOnSSR: false`. See [encryption-searchable.md](encryption-searchable.md) (Section 2.3).

- **Protected Extension Hooks (Subclassing Only)**:
  - `protected _invalidateUnpaginatedData(): void`: Clears cached `fetchAll()` unpaginated results and increments the internal fetch request ID.
  - `protected _invalidateRangeCache(): void`: Clears side-channel virtual scroll `_rangeCache` and in-flight range promises.
  - `protected _invalidateVerifiedStream(): void`: Resets the post-verified candidate stream used for encrypted server-side filtering.
  - `protected onFilterUpdated(): void` / `protected onSortUpdated(): void`: Overrides `ADataProvider` hooks to automatically invalidate unpaginated cache on filter/sort changes.

- **Example Usage**:
  ```ts
  import { CFlatServerDataProvider } from '@katlux/providers'

  const userProvider = new CFlatServerDataProvider({
    pageSize: 15,
    currentPage: 1,
    SSR: true
  })

  // Set unique context key for SSR hydration
  userProvider.setContextKey('admin-user-list')

  // Register custom async fetcher
  await userProvider.setPageDataHandler(async (currentPage, pageSize, filter, sortList) => {
    const data = await $fetch('/api/users', {
      params: { page: currentPage, limit: pageSize, filter, sort: sortList }
    })
    return {
      rows: data.items,
      rowCount: data.total
    }
  })
  ```
