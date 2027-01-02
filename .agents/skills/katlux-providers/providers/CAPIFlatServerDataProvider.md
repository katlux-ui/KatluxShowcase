### `CAPIFlatServerDataProvider` / `CAPITreeServerDataProvider`
Handle full API integration with automatic query generation. Pagination, filtering, and sorting are executed on the server via query parameters.

- **`setAPIUrl(url: string)`**: Sets the endpoint and triggers initial load.
- **`apiUrl`**: `Ref<string>` - The active API endpoint.

| Provider Option | Type | Description |
| --- | --- | --- |
| `cacheStrategy` | `ECacheStrategy`| Persistence engine for this provider |
| `cacheLifetime` | `number` | Expiration in milliseconds |
| `refreshOnMutation`| `boolean` | Reload data after `delete`/`update` (Default: true) |
| `encryption` | `IProviderEncryptionOptions` | Client-side decryption config (`fields: string[]`, `key`, `strict`). Automatically decrypts received page slices on-the-fly via `decryptPageRows()`. |
| `maxCandidateRefillPages` | `number` | Bounded maximum of server page fetches per page load or range fill during encrypted candidate verification (default: `3`, hard cap: `20`). |
| `candidateRefillConcurrency` | `number` | Maximum concurrent candidate-verification refill requests issued per wave once `serverRowCount` is known (default: `2`, hard cap: `10`; set to `1` for strictly sequential refills). |
| `queryMethod` | `'GET' \| 'POST'` | Explicit HTTP method override for read queries. When omitted, encrypted-field filters and sorts default to `'POST'` JSON body while non-encrypted queries use `'GET'`. Set `'POST'` for all queries or `'GET'` to opt out for legacy GET-only servers. |
| `queryUrl` | `string` | Optional dedicated endpoint URL for `POST` JSON-body queries (prevents REST `POST` collisions with `create()` on `apiUrl`). |
| `filterTransport` | `'query' \| 'body' \| 'auto'` | Query/filter transport mode. Default (omitted): `POST` JSON body when the active filter or sort list references encrypted fields, `GET` otherwise. `'query'` forces `GET` (explicit opt-out for legacy GET-only servers), `'body'` forces `POST` JSON body, and `'auto'` uses `POST` for encrypted queries or whenever the resolved `GET` URL exceeds `queryLengthThreshold`. |
| `queryLengthThreshold` | `number` | URL character-length threshold for non-encrypted queries under `filterTransport: 'auto'` (default: `2048`). |

- **Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `refresh(hardRefresh?)`| `boolean` | Manual trigger for reload. Cache will only be overridden if `hardRefresh` parameter is true. |
| `loadPageData(opts)` | `{ disableCache?: boolean }` | Core logic for data retrieval |
| `fetchAll(opts?)` | `{ disableCache?: boolean; signal?: AbortSignal }` | Fetches unpaginated dataset (`pageSize: 0`, `sideChannel: true`) into `unpaginatedData`/`allData` without mutating `pageData`, `currentPage`, `pageSize`, or `rowCount` |
| `create(item)` | `TRow` | Async POST request to creation endpoint |
| `update(item)` | `TRow` | Async PUT request to update endpoint |
| `delete(items)` | `TRow[]` | Async batch deletion via endpoint |
| `batchUpdates(fn)` | `() => R` | Inherited from `ADataProvider`. Groups multiple mutations or state changes so `notify()` fires once. |

#### Server-Side Encrypted Datatable & Search Integration
When querying backend persistence endpoints (e.g. server-side datatable backends or Cloudflare stateless edge workers) that store and return encrypted records:
```ts
const provider = new CAPIFlatServerDataProvider({
  pageSize: 10,
  cacheStrategy: ECacheStrategy.IndexedDB,
  // Encrypted-field filters and sorts automatically use POST JSON-body transport by default.
  // Set queryUrl to avoid REST POST collisions with create() on apiUrl.
  // For legacy GET-only servers, explicitly opt out with filterTransport: 'query' (or queryMethod: 'GET').
  queryUrl: '/api/encryptedDataList/search',
  encryption: {
    enabled: true,
    // Never place encryption keys in runtimeConfig.public (exposed to every browser).
    // Client-side: resolve keys dynamically from an authenticated session / KMS callback.
    // Server-side: use server-only useRuntimeConfig().dataEncryptionKey or process.env.DATA_KEY.
    key: async () => await useAuth().getSessionKey(),
    fields: ['name', 'email', 'salary']
  }
})
provider.setAPIUrl('/api/encryptedDataList')

// Filtering triggers structured queries to the server;
// The server matches queries against HMAC blind indices / GIN trigrams and returns encrypted envelopes.
// CAPIFlatServerDataProvider automatically decrypts and verifies received page rows for KDatatable.
// For candidate-superset queries (trigrams / range buckets / negated approximate filters), refills are bounded by
// maxCandidateRefillPages (default: 3, hard cap: 20) and fetched in parallel waves up to candidateRefillConcurrency
// (default: 2, hard cap: 10 — lowers latency, not rows scanned). Expected rows scanned per page ≈ pageSize / p
// (short pages & approximate rowCount/rowCountMeta when capped; fetchAll sends pageSize: 0). Negated blind-index
// equality (!=, ne, nin with Array/Set on *_bidx) remains exact server-side NotIn. Pair approximate negations with
// positive AND filters, prefer keyset pagination on large backends, keep decryptOnSSR: false, and see
// encryption-searchable.md (Section 2.3) for the worked rare-vs-common example.
provider.setFilter({
  operator: EDataFilterOperator.In,
  field: { name: 'Elena' },
  active: true
})
```

#### Chart Visualization Architecture & Full-Dataset Loading
Server-side data providers (`CAPIFlatServerDataProvider`, `CFlatServerDataProvider`) display `pageData` (the current page) by default. For full unpaginated charting:
1. Pass `{ fetchAll: true }` to `useChartData(provider, { fetchAll: true })` (default for server providers) — this calls `provider.fetchAll()`, which requests `pageSize: 0` with `sideChannel: true` without mutating `pageData`, `currentPage`, `pageSize`, or `rowCount`.
2. Or call `await provider.fetchAll()` manually — this loads and decrypts the complete dataset into `unpaginatedData` / `allData` and notifies subscribers while leaving paginated `pageData` untouched.

