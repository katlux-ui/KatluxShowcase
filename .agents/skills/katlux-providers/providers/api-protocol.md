## 3.8. API Communication Protocol (Server-Side)
For non-encrypted queries, `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider` transmit the following parameters in the HTTP `GET` URL query string by default.

Whenever an active filter or sort list references an encrypted/search-indexed field — or when configured with **POST JSON-body query transport** (`queryMethod: 'POST'`, `filterTransport: 'body'`, or `filterTransport: 'auto'` exceeding `queryLengthThreshold`, default `2048`) — the entire query payload (`pageNumber`, `pageSize`, `filter`, `sortList`, and tree parameters) is sent directly in the `POST` JSON request body to `queryUrl || apiUrl` (`isQuery: true`). This keeps blind-index tokens, trigram arrays, range-bucket labels, and encrypted sort metadata out of URLs, HTTP access logs, proxy logs, and browser history, and avoids HTTP `414 URI Too Long` limits.

### Migration & Opt-Out for Legacy GET-Only Servers
- **Recommended migration**: Accept `POST` JSON query payloads at `queryUrl` (e.g. `/api/v1/users/search`, avoiding collisions with `POST create()` on `apiUrl`) or on `apiUrl` itself.
- **Temporary opt-out**: Existing GET-only backends can explicitly force URL query strings by setting `filterTransport: 'query'` or `queryMethod: 'GET'` on the provider (note: search tokens and bucket labels will appear in request URLs and remain subject to proxy/browser URL-length limits).

### Standard Parameters (Flat & Tree)
| Parameter | Type | Description |
| --- | --- | --- |
| `pageNumber` | `number` | Current 1-based page index |
| `pageSize` | `number` | Items per page (0 = no pagination) |
| `filter` | `JSON` (`IDataFilter` in POST body) | Serialized `IDataFilter` object |
| `sortList` | `JSON` (`IDataSort[]` in POST body) | Serialized `IDataSort[]` array |

### Tree-Specific Parameters
| Parameter | Type | Description |
| --- | --- | --- |
| `expandedNodes` | `JSON` string in `GET`; `(string \| number)[]` in `POST` body | Expanded node IDs |
| `parentKey` | `string` | Field key for ancestor reference |
| `idKey` | `string` | Field key for unique identifier |
| `paginateBy` | `string` | `'all'` or `'root'` |
| `expandedByDefault`| `boolean` | Initial expansion state |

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
