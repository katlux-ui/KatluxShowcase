### `CAPITreeServerDataProvider`
API-based Server-side Tree Data Provider extending `CTreeServerDataProvider` and implementing `AAPIDataProvider`.
- **Purpose**: Connects server-side tree logic with `RequestProvider` for remote HTTP endpoints expecting node expansion queries (`expandedNodes`).
- **Features**: API URL configuration (`setAPIUrl(url)`), request caching/deduplication, stale response discarding, `fetchAll()` full-dataset caching into `unpaginatedData`/`allData` via `sideChannel: true` without mutating `pageData`, `currentPage`, `pageSize`, or `rowCount` (with automatic invalidation on `refresh(true)`, `setAPIUrl()`, and `create()`/`update()`/`delete()` mutations), and field-level/payload encryption (`setEncryption()`, `clearEncryption()`).

```typescript
const provider = new CAPITreeServerDataProvider({
  cacheStrategy: ECacheStrategy.Memory,
  cacheLifetime: 30000
})
provider.setAPIUrl('/api/v1/taxonomy')
```

