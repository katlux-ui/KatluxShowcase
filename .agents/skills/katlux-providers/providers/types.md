## 3.1. Core Types & Key Interfaces

| Interface / Enum | Purpose | Key Properties / Values |
| --- | --- | --- |
| `EDataFilterOperator` | Available filter operators | `Equal` (`==`), `NotEqual` (`!=`), `GreaterThan` (`>`), `LessThan` (`<`), `GreaterThanOrEqual` (`>=`), `LessThanOrEqual` (`<=`), `In`, `NotIn`, `And`, `Or`, `Nand`, `Nor` |
| `IDataFilter` | Structured filter query | `{ operator: EDataFilterOperator, field: TDataRow \| IDataFilter \| IDataFilter[], active: boolean }` |
| `IDataSort` | Sorting configuration | `{ field: string, direction: 'asc' \| 'desc' }` |
| `IDataResult` | Standardized API response | `{ rowCount: number, rows: T[] }` |
| `ECacheStrategy` | Caching persistence tiers | `Memory`, `ServerSession`, `BrowserSession`, `LocalStorage`, `IndexedDB`, `Cookie`, `Application` |
| `EEncryptionAlgorithm` | Type-safe encryption algorithms | `AES_GCM`, `AES_CBC`, `RSA_OAEP_4096_AES_GCM_256`, `ECDH_P256_AES_GCM_256`, `NODE_CRYPTO` |
| `ICbcKeyPair` | Pre-derived AES-CBC + HMAC keys | `{ encKey: CryptoKey, macKey: CryptoKey }` |
| `IDataProviderOptions` | Constructor configuration | See table in §3.2 |
| `IKDatatableAction` | Row/Bulk action config | `{ label: string, action: Function, icon?: string, iconOnly?: boolean, type?: string, visible?: Function }` |
| `ITreeNode` | Tree node wrapper | `{ data: Record<string, unknown>, id: string \| number, parentId: string \| number \| null, depth: number, hasChildren: boolean, isExpanded: boolean }` |
| `ICompositeItem`| Composite input pair | `{ selection: string \| number \| null, value: unknown }` (e.g. `{ selection: 'en', value: 'Hello' }`) |
| `IBatchProgress`| Batch progress details | `{ loaded: number, total: number, percent: number }` |
| `IBatchLoadedEvent`| Batch load telemetry event | `{ pageNumber: number, rows: T[], totalLoaded: number, rowCount: number }` |
| `IRowCountMeta` | Approximate/exact total metadata | `{ accuracy: 'exact' \| 'approximate', verifiedCount: number, upperBound: number, hasMore: boolean, refillCapped: boolean, refillPagesFetched: number }` |

### Standard Data Structure (`IDataResult`)
All Katlux DataProviders (and components consuming them, such as `KDatatable`, `KLineChart`, `KBarChart`, `KPieChart`, `KCombobox`, etc.) use `IDataResult` as the standard payload format:
```typescript
interface IDataResult<T = unknown> {
    rowCount: number // Total record count (for pagination math)
    rows: T[]       // Array of row item objects
}
```

- **`CFlatClientDataProvider.setData(data: TDataRow[])`**: Accepts an array of row objects (`TDataRow[]`) to populate local client-side data.
- **Provider-Agnostic Integration**: Katlux components (Datatables, Charts, Pickers) do NOT depend on a specific DataProvider class. They accept any DataProvider instance (`CAPIFlatServerDataProvider`, `CFlatClientDataProvider`, `CAPIFlatClientDataProvider`, `RequestProvider`, etc.) or plain reactive arrays. Internal composables (`useChartData`, `useFilterLogic`) automatically extract rows from `.pageData` or `.allData` refs.

---
