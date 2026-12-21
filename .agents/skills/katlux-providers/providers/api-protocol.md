## 3.8. API Communication Protocol (Server-Side)
By default, `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider` transmit the following parameters in the HTTP `GET` URL query string.

When opted into **POST JSON-body query transport** (`queryMethod: 'POST'`, `filterTransport: 'body'`, or `filterTransport: 'auto'` exceeding `queryLengthThreshold`), the same fields are sent directly in the `POST` JSON request body to `queryUrl || apiUrl` (`isQuery: true`), keeping blind-index tokens, trigram arrays, and range-bucket lists out of URLs and HTTP access logs and avoiding HTTP `414 URI Too Long` limits.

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
