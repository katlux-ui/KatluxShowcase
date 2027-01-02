## 3.2. Base Class: `ADataProvider`

`ADataProvider` is the core foundation for all data providers.

> [!IMPORTANT]
> **Framework-Agnostic Core**: `@katlux/providers` is a **100% standalone TypeScript library** with zero runtime dependencies on Vue or any framework. It can run in Node.js, CLI utilities, Vanilla JS, React, Svelte, or Vue 3 / Nuxt 3.
>
> - **Observer Pattern**: Use `provider.subscribe((state) => { ... })` to listen to updates.
> - **Auto-Bound Methods**: All provider methods (`setFilter`, `setCurrentPage`, `refresh`, etc.) are auto-bound in the constructor, making them safe to destructure directly.
> - **Pure Native State**: Provider properties are pure native TypeScript values (`pageData: T[]`, `rowCount: number`, `loading: boolean`, `currentPage: number`, etc.) with zero runtime overhead or call stack bottlenecks. Ingestion of 1,000,000 items is sub-50ms.
> - **Vue 3 Reactivity**: In Vue 3 and Nuxt 3, use the `useDataProvider` composable from `@katlux/toolkit` for idiomatic Vue reactivity, computed filtering/sorting, and automatic SSR lifecycle cleanup without memory leaks.

### Constructor Options (`IDataProviderOptions`)
| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `filter` | `IDataFilter` | `null` | Initial filter configuration |
| `sortList` | `IDataSort[]` | `[]` | Initial sort configuration |
| `pageSize` | `number` | `10` | Items per page. Set `<= 0` for unpaged mode. |
| `currentPage` | `number` | `1` | Starting page |
| `SSR` | `boolean` | `false` | Server-side rendering flag |
| `cacheStrategy` | `ECacheStrategy` | `undefined` | Persistence engine |
| `cacheLifetime` | `number` | `undefined` | Cache expiration in milliseconds |
| `filterDebounce` | `number` | `300` | Debounce time in ms for `setFilter` |
| `sortDebounce` | `number` | `200` | Debounce time in ms for `setSortList` |
| `locale` | `string` | `undefined` | BCP 47 locale tag for `Intl.Collator` string sorting (numeric collation enabled) |
| `context` | `Record<string, unknown>` | `undefined` | Framework-agnostic SSR context (React SSR state, Next.js context, or Nuxt app instance) |
| `nuxtApp` | `unknown` | `undefined` | *(Deprecated, use `context`)* Nuxt app instance for backward compatibility |
| `refreshOnMutation` | `boolean` | `true` | Reload data after `create`/`update`/`delete` |
| `maxCandidateRefillPages` | `number` | `3` | Maximum server page fetches per page load or range fill during encrypted candidate verification (hard cap: `20`) |
| `candidateRefillConcurrency` | `number` | `2` | Maximum concurrent candidate-verification refill requests issued per wave once `serverRowCount` is known (hard cap: `10`; set to `1` for strictly sequential refills) |

### State Properties (Pure native TypeScript properties)
- **`pageData`**: `T[]` - Current visible slice of data.
- **`rowCount`**: `number` - Total results (filtered count or server total; upper-bound approximation when `isRowCountApproximate` is `true`).
- **`isRowCountApproximate`**: `boolean` - `true` when server-side encrypted candidate verification is active and unverified server candidate pages remain (`rowCount` is an upper bound); transitions to `false` once the candidate stream is exhausted or when post-verification is not active.
- **`rowCountMeta`**: `IRowCountMeta` - Structured accuracy metadata (`accuracy: 'exact' | 'approximate'`, `verifiedCount`, `upperBound`, `hasMore`, `refillCapped`, `refillPagesFetched`).
- **`loading`**: `boolean` - Active data operation status.
- **`error`**: `Error | unknown` - Last error encountered during fetch.
- **`currentPage`**: `number` - Active page index (1-based).
- **`pageSize`**: `number` - Items per page.
- **`filter`**: `IDataFilter | null` - Active filter configuration.
- **`sortList`**: `IDataSort[]` - Active multi-column sort array.
- **`stateVersion`**: `number` - Monotonically increasing version counter incremented on every `notify()` or mutation.
- **`hasPendingDebounce`**: `boolean` - Readonly indicator that is `true` while a debounced `setFilter` or `setSortList` load has not yet executed (cleared when the debounced load fires or `cancelPending()` is called).
- **`SSR`**: `boolean` - Server-side rendering flag.

> **Architecture Note (Headless Data Layer & Client/Server Parity)**:
> - **Zero Selection Crosstalk**: Selection state (`selectedRows`, `selectAll`, `selectAllScope`, `unselectedRows`) is transient UI state owned exclusively by presentation components like `KDatatable`. DataProviders remain pure headless data engines (fetching, caching, sorting, filtering, pagination) with zero selection state, ensuring multiple components (e.g. Datatable + Combobox) can safely share the same provider without cross-component selection collisions.
> - **Unified Contract Across Client & Server**: DataProvider semantics are identical whether using a client-side provider (`CFlatClientDataProvider`) or server-side provider (`CAPIFlatServerDataProvider`). In dataset-scope selection and virtual scrolling, `selectedRows` is passed as `[]` because massive datasets cannot be enumerated in client memory. Handlers must inspect `isAllSelected` and `filter` to perform dataset/query-level operations. DataProviders do not fabricate artificial DOM viewport slices.

### Methods
- **`setFilter(filter: IDataFilter | null, immediate: boolean = false)`**: Updates filter and resets to page 1. Set `immediate: true` to bypass the 300ms debounce.
- **`setSortList(sort: IDataSort[], immediate: boolean = false)`**: Updates sorting and resets to page 1.
- **`setCurrentPage(page: number): Promise<void>`**: Direct page navigation. Returns a Promise resolving only after network/provider data has loaded and processed.
- **`setPageSize(size: number): Promise<void>`**: Updates items per page; resets to page 1 and awaits data loading.
- **`prevPage(): Promise<void>`**: Navigates to previous page and awaits data loading.
- **`nextPage(): Promise<void>`**: Navigates to next page and awaits data loading.
- **`batchUpdates<R>(fn: () => R): R`**: Batches multiple state updates or mutations so that `notify()` and subscriber events fire exactly once upon completion rather than on every state change. Supports nested calls and asynchronous handlers.
- **`loadPageData(options?)`**: (Abstract) Core logic for data retrieval. Supports `{ disableCache: true }` to force a fresh fetch.
- **`refresh(hardRefresh?: boolean)`**: Re-runs the last request and reloads data. Cache will only be overridden if `hardRefresh` is true.
- **`cancelPending()`**: Cancels any pending debounced filter/sort loads and clears `hasPendingDebounce`.
- **`subscribe(listener: (provider) => void): () => void`**: Subscribes a listener to provider state updates. Returns an unsubscribe function.
- **`notify()`**: Dispatches current state to all active subscribers and increments `stateVersion`.
- **`onSortChanged(listener: (sortList: IDataSort[]) => void): () => void`**: Subscribes specifically to sort changes.
- **`onFilterChanged(listener: (filter: IDataFilter | null) => void): () => void`**: Subscribes specifically to filter changes.
- **`onDataChanged(listener: (pageData: T[]) => void): () => void`**: Subscribes specifically to page data changes.
- **`getState(): IDataProviderState<T>`**: Returns an immutable snapshot object of current state (`currentPage`, `pageSize`, `filter`, `sortList`, `stateVersion`).
- **`setState(partial: Partial<IDataProviderState<T>>, options?: IDataProviderSetStateOptions): void`**: Atomically updates provider state. Supports `{ silent: true }` to avoid auto-triggering data loads.
- **`onStateChange(listener: TDataProviderStateChangeListener<T>): () => void`**: Subscribes specifically to state change events, providing an array of changed keys. Returns unsubscribe function.
- **`serializeState(): string`**: Serializes active pagination, filters, and sorts to a URL query string (e.g. `page=2&pageSize=25`).
- **`deserializeState(serialized: string, options?: IDataProviderSetStateOptions): void`**: Restores provider state from a URL query string.

### Protected Extension Hooks (Subclassing Only)
> [!NOTE]
> The following `protected` methods are internal extension hooks intended strictly for custom subclasses extending `ADataProvider`, not for standard consumer usage.
- **`protected onFilterUpdated(): void`**: Lifecycle hook invoked whenever `filter` or `locale` changes. Subclasses override this to mark filter/sort caches dirty or invalidate unpaginated caches.
- **`protected onSortUpdated(): void`**: Lifecycle hook invoked whenever `sortList` or `locale` changes.
- **`protected _querySignature(): string`**: Returns a deterministic signature of `filter`, `sortList`, and `pageSize` for cache and stale-response validation.
- **`protected _guardEncryptedSorting(sortList: IDataSort[]): void`**: Emits a warning if sorting is requested on an encrypted field without shadow range buckets or `decryptedCache`.

---
