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

- **Reactive Properties**:
| Property | Type | Description |
| --- | --- | --- |
| `pageData` | `Ref<TRow[]>` | Current page slice of records |
| `unpaginatedData` | `TRow[] \| null` | Cached unpaginated rows from `fetchAll()` matching the active query signature (`null` when invalidated) |
| `allData` | `TRow[]` | Returns `unpaginatedData` when valid for the active query signature, otherwise accumulated rows |
| `rowCount` | `Ref<number>` | Total matching record count returned by the handler |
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
| `fetchAll(opts?)` | `{ disableCache?: boolean; signal?: AbortSignal }` | Fetches unpaginated dataset (`pageSize: 0`) into `unpaginatedData`/`allData` without altering active `pageSize`. Captures query signature before awaiting, discards stale or aborted responses, and invalidates on filter/sort updates, `refresh()`, and mutations |
| `loadMore()` | `none` | Progressively fetches and accumulates the next page into `allData` with deduplication |
| `refresh(hardRefresh?)` | `boolean` | Re-runs the handler; overrides cache if `hardRefresh = true` |
| `setFilter(filter)` | `IDataFilter \| null` | Updates active filter criteria and resets to page 1 |
| `setSortList(sorts)` | `IDataSort[]` | Updates sort order and resets to page 1 |
| `batchUpdates(fn)` | `() => R` | Inherited from `ADataProvider`. Groups multiple mutations or state changes so `notify()` fires once. |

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
