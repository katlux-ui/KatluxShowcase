---
name: katlux-providers
description: Complete reference for Katlux data management architecture (@katlux/providers). Covers ADataProvider base class, all client-side and server-side data providers, RequestProvider, caching strategies, encryption, offline queue, auto-imported composables, and the API communication protocol. Use this skill for any task involving data fetching, filtering, sorting, pagination, or state management.
---

# Katlux Data Management Architecture (`@katlux/providers`)

## 3.1. Core Types & Key Interfaces

| Interface / Enum | Purpose | Key Properties / Values |
| --- | --- | --- |
| `EDataFilterOperator` | Available filter operators | `Equal` (`==`), `NotEqual` (`!=`), `GreaterThan` (`>`), `LessThan` (`<`), `GreaterThanOrEqual` (`>=`), `LessThanOrEqual` (`<=`), `In`, `NotIn`, `And`, `Or`, `Nand`, `Nor` |
| `IDataFilter` | Structured filter query | `{ operator: EDataFilterOperator, field: string \| IDataFilter[], active: boolean }` |
| `IDataSort` | Sorting configuration | `{ field: string, direction: 'asc' \| 'desc' }` |
| `IDataResult` | Standardized API response | `{ rowCount: number, rows: any[] }` |
| `ECacheStrategy` | Caching persistence tiers | `Memory`, `ServerSession`, `BrowserSession`, `LocalStorage`, `IndexedDB`, `Cookie`, `Application` |
| `IDataProviderOptions` | Constructor configuration | See §3.2 |
| `IKDatatableAction` | Row/Bulk action config | `{ label: string, action: Function, icon?: string, iconOnly?: boolean, type?: string, visible?: Function }` |
| `ITreeNode` | Tree node wrapper | `{ data: any, id: any, parentId: any, depth: number, hasChildren: boolean, isExpanded: boolean }` |
| `ICompositeItem`| Composite input pair | `{ selection: any, value: any }` |

### Standard Data Structure (`IDataResult`)
All Katlux DataProviders use `IDataResult` as the standard payload format:
```typescript
interface IDataResult<T = any> {
    rowCount: number // Total record count (for pagination math)
    rows: T[]       // Array of row item objects
}
```

---

## 3.2. Base Class: `ADataProvider`

> [!IMPORTANT]
> **Framework-Agnostic Core**: `@katlux/providers` is a **100% standalone TypeScript library** with zero runtime dependencies on Vue or any framework. It can run in Node.js, CLI utilities, Vanilla JS, React, Svelte, or Vue 3 / Nuxt 3.
>
> - **Observer Pattern**: Use `provider.subscribe((state) => { ... })` to listen to updates.
> - **Auto-Bound Methods**: All provider methods are auto-bound in the constructor, making them safe to destructure directly.
> - **Pure Native State**: Provider properties are pure native TypeScript values with zero runtime overhead.
> - **Vue 3 Reactivity**: In Vue 3 and Nuxt 3, use the `useDataProvider` composable from `@katlux/toolkit`.

### Constructor Options (`IDataProviderOptions`)
| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `filter` | `IDataFilter` | `null` | Initial filter configuration |
| `sortList` | `IDataSort[]` | `[]` | Initial sort configuration |
| `pageSize` | `number` | `10` | Items per page |
| `currentPage` | `number` | `1` | Starting page |
| `SSR` | `boolean` | `false` | Server-side rendering flag |
| `urlPageParam` | `string` | `undefined` | URL query key for page sync (e.g. `'p'`) |
| `cacheStrategy` | `ECacheStrategy` | `undefined` | Persistence engine |
| `cacheLifetime` | `number` | `undefined` | Cache expiration in milliseconds |
| `filterDebounce` | `number` | `300` | Debounce time in ms for `setFilter` |
| `sortDebounce` | `number` | `200` | Debounce time in ms for `setSortList` |
| `context` | `any` | `undefined` | Framework-agnostic SSR context |
| `refreshOnMutation` | `boolean` | `true` | Reload data after `create`/`update`/`delete` |

### State Properties
- **`pageData`**: `T[]` - Current visible slice of data.
- **`rowCount`**: `number` - Total results (filtered count or server total).
- **`loading`**: `boolean` - Active data operation status.
- **`error`**: `any` - Last error encountered during fetch.
- **`currentPage`**: `number` - Active page index (1-based).
- **`pageSize`**: `number` - Items per page.
- **`filter`**: `IDataFilter | null` - Active filter configuration.
- **`sortList`**: `IDataSort[]` - Active multi-column sort array.
- **`selectedRows`**: `T[]` - Array of currently selected items.
- **`selectAll`**: `boolean` - Global selection toggle state.

### Methods
- **`setFilter(filter: IDataFilter | null, immediate: boolean = false)`**: Updates filter and resets to page 1. Set `immediate: true` to bypass the 300ms debounce.
- **`setSortList(sort: IDataSort[], immediate: boolean = false)`**: Updates sorting and resets to page 1.
- **`setCurrentPage(page: number)`**: Direct page navigation.
- **`setPageSize(size: number)`**: Updates items per page; resets to page 1.
- **`refresh(hardRefresh?: boolean)`**: Re-runs the last request. Cache only overridden if `hardRefresh` is true.
- **`subscribe(listener: (state) => void): () => void`**: Subscribes to provider state updates. Returns an unsubscribe function.
- **`getState(): IDataProviderState<T>`**: Returns an immutable snapshot object of current state.
- **`setState(partial: Partial<IDataProviderState<T>>, options?: IDataProviderSetStateOptions): void`**: Atomically updates provider state. Supports `{ silent: true }`.
- **`onStateChange(listener): () => void`**: Subscribes specifically to state change events, providing an array of changed keys.
- **`serializeState(): string`**: Serializes active pagination, filters, and sorts to a URL query string.
- **`deserializeState(serialized: string, options?): void`**: Restores provider state from a URL query string.

---

## 3.2.1. Vue 3 Integration: `useDataProvider` Composable & Pinia Store Sync

```typescript
import { CFlatClientDataProvider } from '@katlux/providers'
import { useDataProvider } from '#toolkit/composables/useDataProvider'
import { useCatalogStore } from '~/stores/catalog'
import { storeToRefs } from 'pinia'

const provider = new CFlatClientDataProvider({ pageSize: 10 })
provider.setData(users)

// Optional: Pass external Pinia store refs for bidirectional synchronization
const store = useCatalogStore()
const { currentPage, pageSize, filter, sortList, selectedRows, selectAll } = storeToRefs(store)

const {
    pageData,        // ShallowRef<T[]> (current page data)
    virtualRows,     // ShallowRef<T[]> (full ordered array of visible rows for virtual scroll)
    rowCount,        // Ref<number>
    loading,         // Ref<boolean>
    error,           // Ref<any>
    currentPage,     // Ref<number> (synced with Pinia)
    pageSize,        // Ref<number>
    filter,          // Ref<IDataFilter | null>
    sortList,        // Ref<IDataSort[]>
    selectedRows,    // Ref<any[]>
    selectAll,       // Ref<boolean>
    setCurrentPage,  // (page: number) => void
    setPageSize,     // (size: number) => void
    setFilter,       // (filter: IDataFilter | null) => void
    setSortList,     // (sortList: IDataSort[]) => void
    refresh,         // (hardRefresh?: boolean) => Promise<void>
} = useDataProvider(provider, {
    currentPage,
    pageSize,
    filter,
    sortList,
    selectedRows,
    selectAll
})
```

**Why use `useDataProvider`?**
1. **Idiomatic Vue Reactivity**: Directly works with `watch()`, `computed()`, and template auto-unwrapping.
2. **Lifecycle Safety**: Automatically cleans up via `onScopeDispose()`. Eliminates SSR memory leaks.
3. **Pinia & URL Store Bridge**: Bidirectional updates guarded with internal recursion locks.
4. **Component Compatibility**: Katlux components consume `useDataProvider` under the hood.

---

## 3.2.2. React 18+ Integration: `useSyncExternalStore`

```tsx
import { useSyncExternalStore, useMemo } from 'react'
import { CFlatServerDataProvider } from '@katlux/providers'

export function useDataProvider(provider) {
  return useSyncExternalStore(
    (onStoreChange) => provider.subscribe(onStoreChange),
    () => provider.getState(),
    () => provider.getState() // SSR snapshot
  )
}
```

---

## 3.3. Client-Side Data Providers

### `CFlatClientDataProvider`
Manages local arrays with client-side logic, extending `AEncryptedClientProvider`.
- **`setData(data: any[]): Promise<void> | void`**: Ingests dataset into provider. When encryption is enabled, eagerly encrypts designated `fields` before storing in `allData`. Plaintext never persists in `allData`. Pre-encrypted envelopes (`__encrypted: true`) pass through unchanged (idempotent).
- **`setDataChunked(data: any[], options?: ISetDataChunkedOptions): Promise<void>`**: Ingests massive datasets in batches, yielding between chunks to keep the browser UI responsive (`chunkSize`, `onProgress`, `yieldStrategy`).
- **`setEncryption(options)` / `clearEncryption()`**: Dynamically updates, rotates, or wipes cryptographic keys and cached ciphers at runtime.
- **`allData`**: `Ref<any[]>` - Complete source dataset (retains ciphertext for encrypted fields in JS memory).
- **`pageData`**: `Ref<any[]>` - Active visible page slice (lazily decrypted into plaintext on active page render).
- **`rowMap`**: `readonly TRow[]` - Reference map array maintaining the active filtered & sorted row references.
- **`updateMap()`**: Explicitly forces recalculation of the `rowMap` if items inside `allData` were modified in-place.
- **`setFilter(filter: IDataFilter | null, immediate: boolean = false)`**: Applies structured filter. With `encryption.searchIndex: true`, performs exact match (`==`, `!=`) and substring search (`in`) on encrypted fields using HMAC-SHA256 blind index tokens and trigram sets via `CSearchIndex`.

### `CTreeClientDataProvider`
Builds and manages reactive trees from flat arrays, extending `CFlatClientDataProvider`.
- **`setData(data: any[]): Promise<void> | void`**: Ingests hierarchical items. Encrypts sensitive fields eagerly while preserving structural keys (`idKey`, `parentKey`) in plaintext.
- **`setDataChunked(data: any[], options?)`**: Chunked ingestion for large trees.
- **Constructor Options (`ITreeDataProviderOptions`)**:
| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `idKey` | `string` | `'id'` | Unique identifier field |
| `parentKey` | `string` | `'parentId'`| Parent reference field |
| `expandedByDefault`| `boolean` | `false` | Initial node state |
| `paginateBy` | `string` | `'all'` | `'all'` (flat) or `'root'` (hierarchical) |
| `encryption` | `IProviderEncryptionOptions` | `undefined` | AES-GCM encryption configuration |
- **`setFilter(filter: IDataFilter | null)`**: Filters tree nodes client-side. When `searchIndex: true`, matches on encrypted fields and expands parent ancestors.

### `CAPIFlatClientDataProvider` / `CAPITreeClientDataProvider`
Fetch a dataset **once** from an API and manage it locally.
- **Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `setAPIUrl(url)` | `string` | Sets endpoint and triggers initial fetch |
| `refresh(hardRefresh?)`| `boolean` | Manually refetch the entire dataset |
| `setFilter(filter)` | `IDataFilter \| null` | Applies a structured filter to the locally cached dataset |
| `create(item)` | `any` | POST to API and update local state |
| `update(item)` | `any` | PUT to API and update local item |
| `delete(items)` | `any[]` | DELETE from API and remove locally |

### Tree-Specific Methods (Client Providers)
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

### `CAPIFlatServerDataProvider` / `CAPITreeServerDataProvider`
Handle full API integration with automatic query generation. Pagination, filtering, and sorting are executed on the server.

- **`setAPIUrl(url: string)`**: Sets the endpoint and triggers initial load.
- **Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `refresh(hardRefresh?)`| `boolean` | Manual trigger for reload |
| `create(item)` | `any` | Async POST request to creation endpoint |
| `update(item)` | `any` | Async PUT request to update endpoint |
| `delete(items)` | `any[]` | Async batch deletion via endpoint |

### `CFlatServerDataProvider`
Handler-based server-side flat data provider that delegates pagination, filtering, and sorting to a custom async handler function.
- **Purpose**: Use when API requests require custom logic, GraphQL queries, non-standard endpoints, or multi-source data aggregation.

- **Constructor Options (`IDataProviderOptions`)**:
| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `pageSize` | `number` | `10` | Default items per page |
| `SSR` | `boolean` | `false` | Enable Nuxt SSR hydration via `getAsyncData` |
| `deduplicate` | `boolean` | `true` | Prevent duplicate concurrent fetches |

- **Methods**:
| Method | Parameters | Description |
| --- | --- | --- |
| `setContextKey(key)` | `string` | Sets a stable unique key for Nuxt SSR hydration |
| `setPageDataHandler(handler)` | `TPageDataHandler` | Sets the async fetching function and triggers initial load |
| `refresh(hardRefresh?)` | `boolean` | Re-runs the handler; overrides cache if `hardRefresh = true` |
| `setFilter(filter)` | `IDataFilter \| null` | Updates active filter criteria and resets to page 1 |
| `setSortList(sorts)` | `IDataSort[]` | Updates sort order and resets to page 1 |

- **Example Usage**:
  ```ts
  import { CFlatServerDataProvider } from '@katlux/providers'

  const userProvider = new CFlatServerDataProvider({
    pageSize: 15,
    SSR: true
  })

  userProvider.setContextKey('admin-user-list')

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

### `CTreeServerDataProvider`
Hierarchical equivalent of `CFlatServerDataProvider`.
- **Tree Persistence**: Automatically syncs `expandedNodes` with the server via the handler.
- **Handler Signature**: `(page, size, filter, sort, treeParams) => Promise<IDataResult>`

---

## 3.5. Infrastructure Providers

### `RequestProvider`
The core engine for all HTTP communication, supporting deduplication, tag-based registry auto-refreshes, offline mutation queuing, and caching.

- **Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `registerRequest<T>(url, opts)` | `string, IRequestOptions` | Executes a request with deduplication, offline enqueuing, or tag-based registry notifications |
| `setCacheProvider(provider)` | `ACacheProvider \| ECacheStrategy` | Configures global caching strategy |
| `setCacheLifetime(ms)` | `number` | Sets default global expiration (milliseconds) |
| `setDeduplicate(bool)` | `boolean` | Toggle request deduplication |
| `onDataReceived(cb)` | `(data: any) => void` | Registers a callback triggered when data is successfully received |
| `refresh(hardRefresh)` | `boolean` | Re-runs the last request |

- **Constructor**: `new RequestProvider(provider?, lifetime?, deduplicate?, tags?)`

- **`IRequestOptions` Properties**:
| Property | Type | Description |
| --- | --- | --- |
| `method` | `string` | HTTP method (`'GET'`, `'POST'`, `'PUT'`, `'DELETE'`, `'PATCH'`. Default: `'GET'`) |
| `body` | `any` | Request body data |
| `query` | `Record<string, any>` | URL query parameters |
| `headers` | `Record<string, string>` | Custom HTTP headers |
| `cacheStrategy` | `ECacheStrategy` | Override global strategy for this request |
| `lifetime` | `number` | Override global expiration for this request |
| `key` | `string` | Custom unique key for caching/deduplication |
| `deduplicate` | `boolean` | Override global deduplication setting |
| `disableCache` | `boolean` | Explicitly override cache for this request |
| `tags` | `string[]` | Associated tags for invalidation / auto-refresh upon mutation |
| `queue` | `boolean` | When true, enqueues the mutation into `RequestQueue` instead of dispatching immediately |
| `label` | `string` | Human-readable description for queued mutation display in UI |
| `nuxtApp` | `any` | Nuxt app instance — enables SSR cookie forwarding via h3 |

### `RequestProviderRegistry`
Framework-agnostic static registry mapping active `RequestProvider` instances to tag arrays.

- **Static Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `register(provider, tags)` | `RequestProvider, string[]` | Subscribes a provider instance to the specified tags |
| `unregister(provider)` | `RequestProvider` | Removes a provider instance from the registry |
| `notifyMutation(tags)` | `string[]` | Refreshes all GET providers registered under any of the specified tags |
| `refreshByTag(tag)` | `string` | Refreshes all GET providers registered under the given tag |

### `RequestQueue` (Offline PWA Queue)
Static persistent queue manager for queuing mutations offline and flushing them when connectivity is restored.

- **Storage Options (`EQueueStorage`)**: `IndexedDB` (default), `LocalStorage`, `Memory`.
- **Vue 3 Integration (`useRequestQueue` composable from `@katlux/toolkit`)**:
  ```typescript
  import { useRequestQueue } from '#toolkit/composables/useRequestQueue'

  const {
    queue,           // Ref<IQueuedOperation[]>
    deadLetterQueue, // Ref<IDeadLetterItem[]>
    isFlushing,      // Ref<boolean>
    enqueue,
    flushAll,
    flushOne,
    retryOne,
    discard,
    setStorageBackend
  } = useRequestQueue()
  ```
- **Flushing Behavior**: Processed in **FIFO order**. **Stop-on-first-error** on failures. Server errors (4xx/5xx) move to `deadLetterQueue`.

- **Static Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `init()` | None | Initializes queue storage backend and loads persisted state |
| `enqueue(item)` | `IQueuedOperationInput` | Adds a mutation item to the queue |
| `flushAll(options?)` | `{ tag?: string }` | Flushes queued operations in FIFO order |
| `flushOne(id)` | `string` | Dispatches a specific queued item by ID |
| `retryOne(id)` | `string` | Moves a dead-letter item back to the FRONT of the pending queue |
| `discard(id)` | `string` | Permanently removes an item from queue or deadLetterQueue |

### `KatluxIndexedDB`
Centralized IndexedDB singleton (`DB_NAME = 'KatluxDB'`, `DB_VERSION = 3`) managing shared object stores (`cache`, `queue`, `dead_letter`).

### `EncryptionProvider`
Zero-dependency, native cryptographic toolkit using Web Crypto API (`crypto.subtle`) and `node:crypto`.

- **Available Providers**:
  - `CWebCryptoEncryptionProvider`: AES-GCM-256 with optional PBKDF2/HKDF key derivation.
  - `CWebCryptoAESCBCProvider`: Authenticated AES-CBC-256 + HMAC-SHA-256.
  - `CRSAEncryptionProvider`: Asymmetric RSA-OAEP-4096 + AES-GCM-256 hybrid cipher.
  - `CECDHEncryptionProvider`: Forward-secure ECDH (P-256/384/521) + HKDF + AES-GCM.
  - `CNodeCryptoEncryptionProvider`: Server-side synchronous AES-GCM via `node:crypto`.

- **Provider Methods**:
  - `encrypt(data: any, options?): Promise<IEncryptedPayload | any>`
  - `decrypt(payload: any, options?): Promise<any>`
  - `warmupKey(options?): Promise<void>`
  - `isEncrypted(payload: any): boolean`
  - `clearKeys() / dispose()`: Wipes in-memory key caches.

- **Usage in DataProvider**:
```ts
const customerProvider = new CAPIFlatClientDataProvider({
  idKey: 'id',
  encryption: {
    enabled: true,
    key: () => fetchUserSessionKey(),
    kid: 'user-key-v1',
    decryptOnSSR: false
  }
})

customerProvider.setEncryption({ enabled: true, key: newKey, kid: 'user-key-v2' })
customerProvider.clearEncryption()
```

### `CacheProvider` (Interface: `ACacheProvider`)

- **`CacheProviderFactory`**: The primary way to obtain a cache provider instance.
  - `CacheProviderFactory.getProvider(strategy: ECacheStrategy | string): Promise<ACacheProvider | null>`
  - `CacheProviderFactory.registerDriver(strategy: string, loaderOrClass)`: Registers a custom cache strategy driver.

- **Supported Strategies**:
  - **Server-Side**: `Application` (global), `ServerSession` (per-session)
  - **Client-Side**: `BrowserSession`, `Memory`, `LocalStorage`, `IndexedDB`, `Cookie`

- **Methods (All return `Promise`)**:
| Method | Params | Description |
| --- | --- | --- |
| `get<T>(key)` | `string` | Retrieves cached value |
| `set<T>(key, val, life)`| `string, any, number`| Persists value with lifetime (ms) |
| `remove(key)` | `string` | Evicts specific entry |
| `removeByPrefix(pre)`| `string` | Bulk eviction |
| `getRemainingTime(key)`| `string` | Returns remaining TTL in ms |
| `cleanupExpired()` | None | Purges stale entries |

### Registering a Custom Cache Strategy

**Step 1** — Subclass `ACacheProvider`:
```typescript
import { ACacheProvider, type ICacheEntry } from '@katlux/providers'

export class CMyCustomCache extends ACacheProvider {
	private static instance: CMyCustomCache | null = null
	private storage = new Map<string, ICacheEntry<any>>()

	public static getInstance(): CMyCustomCache {
		if (!this.instance) this.instance = new CMyCustomCache()
		return this.instance
	}

	async get<T>(key: string): Promise<T | null> { /* ... */ }
	async set<T>(key: string, data: T, lifetime: number): Promise<void> { /* ... */ }
	async remove(key: string): Promise<void> { /* ... */ }
	async removeByPrefix(prefix: string): Promise<void> { /* ... */ }
	async getRemainingTime(key: string): Promise<number | null> { /* ... */ }
	async cleanupExpired(): Promise<void> { /* ... */ }
	async getKeyList(): Promise<string[]> { /* ... */ }
}
```

**Step 2** — Register with `CacheProviderFactory`:
```typescript
// plugins/custom-cache.ts
import { CacheProviderFactory } from '@katlux/providers'

export default defineNuxtPlugin(() => {
	CacheProviderFactory.registerDriver('MyCustom', async () => {
		const { CMyCustomCache } = await import('~/services/cache/CMyCustomCache')
		return CMyCustomCache
	})
})
```

**Step 3** — Consume the Strategy:
```typescript
const request = new RequestProvider('MyCustom' as any, 60_000)

const dataProvider = new CAPIFlatServerDataProvider({
	pageSize: 20,
	cacheStrategy: 'MyCustom' as any,
	cacheLifetime: 300_000
})
```

---

## 3.7. Auto-Imported Composables

These composables are globally available in any Nuxt app that installs `@katlux/toolkit`. No import needed.

### `useRequestProvider(provider, tags)`
Vue composable wrapper that registers a `RequestProvider` or `ADataProvider` with `RequestProviderRegistry`. Automatically unregisters on `onUnmounted`.

```typescript
const provider = useRequestProvider(myInvoiceProvider, ['invoices'])
```

### `useUnregisterProvider(provider)`
Explicitly unregisters a provider instance from `RequestProviderRegistry`.

```typescript
onDeactivated(() => useUnregisterProvider(provider))
onActivated(() => RequestProviderRegistry.register(provider, ['invoices']))
```

### `useKatluxContext()`
Returns the request-scoped H3 event context during SSR (`{ event }`), or `null` in client environments.

```typescript
const context = useKatluxContext()
const provider = new CAPIFlatServerDataProvider({ context })
```

### `useFilterLogic()`
The same filter engine used internally by client-side data providers.
```typescript
const { evaluateFilter, filterData, filterTreeData } = useFilterLogic()

// Filter a flat array
const { results } = filterData(myArray, myFilter)

// Filter a flat array representing a tree
const { results, expandedNodes } = filterData(myArray, myFilter, {
  treeOptions: { idKey: 'id', parentKey: 'parentId' }
})
```

### `useSortLogic()`
The same stable merge-sort engine used internally by client-side providers.
```typescript
const { sortData } = useSortLogic()
const sorted = sortData([{ field: 'name', direction: 'asc' }], myArray)
```

### `useDebounce(callback, delay)`
Returns a debounced version of any function.
```typescript
const debouncedSearch = useDebounce((text: string) => { /* ... */ }, 300)
```

### `useRequestQueue()`
Vue composable interface for the offline mutation queue manager.
```typescript
const {
  queue,           // Ref<IQueuedOperation[]>
  deadLetterQueue, // Ref<IDeadLetterItem[]>
  isFlushing,      // Ref<boolean>
  enqueue,
  flushAll,
  flushOne,
  retryOne,
  discard,
  setStorageBackend
} = useRequestQueue()
```

### `useKatluxI18n()`
Resilient, multi-tier internationalization composable.
- **Lookup Priority**: consumer's `$i18n.t` → `appConfig` overrides → built-in dictionaries (23+ locales) → raw key fallback.
```typescript
const { t } = useKatluxI18n()
const greeting = t('Welcome back, {name}!', { name: 'Alex' })
```

---

## 3.8. API Communication Protocol (Server-Side)

When using `CAPIFlatServerDataProvider` or `CAPITreeServerDataProvider`, the URL will include:

### Standard Parameters (Flat & Tree)
| Parameter | Type | Description |
| --- | --- | --- |
| `pageNumber` | `number` | Current 1-based page index |
| `pageSize` | `number` | Items per page (0 = no pagination) |
| `filter` | `JSON` | Serialized `IDataFilter` object |
| `sortList` | `JSON` | Serialized `IDataSort[]` array |

### Tree-Specific Parameters
| Parameter | Type | Description |
| --- | --- | --- |
| `expandedNodes` | `JSON` | Stringified array of expanded node IDs |
| `parentKey` | `string` | Field key for ancestor reference |
| `idKey` | `string` | Field key for unique identifier |
| `paginateBy` | `string` | `'all'` or `'root'` |

### Filter JSON Structure Example
```json
{
  "operator": "in",
  "field": { "product_name": "mont" },
  "active": true
}
```

### Complex Filter (OR) Example
```json
{
  "operator": "or",
  "field": [
    { "operator": "==", "field": { "status": "active" }, "active": true },
    { "operator": "==", "field": { "priority": "high" }, "active": true }
  ],
  "active": true
}
```
