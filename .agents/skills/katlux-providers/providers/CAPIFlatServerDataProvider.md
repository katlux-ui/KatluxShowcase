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

- **Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `refresh(hardRefresh?)`| `boolean` | Manual trigger for reload. Cache will only be overridden if `hardRefresh` parameter is true. |
| `loadPageData(opts)` | `{ disableCache?: boolean }` | Core logic for data retrieval |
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
  encryption: {
    enabled: true,
    // In production, retrieve key dynamically from runtimeConfig or authenticated session callback:
    key: () => useRuntimeConfig().public.dataEncryptionKey, // or KMS session callback
    fields: ['name', 'email', 'salary']
  }
})
provider.setAPIUrl('/api/encryptedDataList')

// Filtering triggers structured queries to the server;
// The server matches queries against HMAC blind indices / GIN trigrams and returns encrypted envelopes.
// CAPIFlatServerDataProvider automatically decrypts the 10 received page rows for KDatatable.
provider.setFilter({
  operator: EDataFilterOperator.In,
  field: { name: 'Elena' },
  active: true
})
```

#### Chart Visualization Architecture & Single-Page Behavior
Server-side data providers (`CAPIFlatServerDataProvider`, `CFlatServerDataProvider`) draw one page by design to accommodate future zooming, virtual navigation, and pagination. For full unpaginated charting or visualizing aggregated metrics across the entire dataset, configure `pageSize: -1` on the provider or use client-side providers (`CFlatClientDataProvider`).

