### `CAPITreeServerDataProvider`
API-based Server-side Tree Data Provider extending `CTreeServerDataProvider` and implementing `AAPIDataProvider`.
- **Purpose**: Connects server-side tree logic with `RequestProvider` for remote HTTP endpoints expecting node expansion queries (`expandedNodes`).
- **Features**: API URL configuration (`setAPIUrl(url)`), automatic `POST` JSON-body query transport for encrypted-field filters and sorts (keeping plain `GET` for non-encrypted queries, with `queryMethod: 'POST' | 'GET'`, `filterTransport: 'query' | 'body' | 'auto'`, `queryLengthThreshold`, and dedicated `queryUrl` to avoid `create()` collisions; set `filterTransport: 'query'` or `queryMethod: 'GET'` to opt out for legacy GET-only servers), request caching/deduplication, stale response discarding, bounded parallel encrypted candidate-verification refills (`maxCandidateRefillPages`, default: `3`, hard cap: `20`; `candidateRefillConcurrency`, default: `2`, hard cap: `10` — reduces round-trip latency, not rows scanned), `fetchAll()` full-dataset caching into `unpaginatedData`/`allData` via `sideChannel: true` without mutating `pageData`, `currentPage`, `pageSize`, or `rowCount` (capped at `MAX_FETCH_ALL_CANDIDATE_PAGES = 100` pages for encrypted candidate verification; invalidated on `refresh(true)`, `setAPIUrl()`, and `create()`/`update()`/`delete()` mutations), and field-level/payload encryption (`setEncryption()`, `clearEncryption()`). For negated trigram/range-bucket filters (`≈ pageSize / p` scan cost, short pages, approximate `rowCount`, deep-page limits) vs. exact negated blind-index equality (`!=`/`ne`/`nin` with `Array`/`Set` on `*_bidx`), see [encryption-searchable.md](encryption-searchable.md) (Section 2.3).

```typescript
const provider = new CAPITreeServerDataProvider({
  cacheStrategy: ECacheStrategy.Memory,
  cacheLifetime: 30000,
  // Encrypted-field filters and sorts automatically use POST JSON-body transport.
  // Configure queryUrl to separate POST read queries from POST create() on apiUrl.
  // For legacy GET-only servers, opt out with filterTransport: 'query' (or queryMethod: 'GET').
  queryUrl: '/api/v1/taxonomy/search'
})
provider.setAPIUrl('/api/v1/taxonomy')
```

