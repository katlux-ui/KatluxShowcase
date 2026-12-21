### `KBulkActions`
- **Purpose**: Container for performing operations on multiple selected rows.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `bulkActions` | `IKDatatableAction[]` | **Required** | Defined actions |
| `selectedRows` | `Record<string, unknown>[]` | **Required** | Current selection array |
| `selectAll` | `boolean` | `false` | Global dataset selection flag |
| `unselectedRows` | `Record<string, unknown>[]` | `[]` | Excluded rows when selectAll is true in dataset scope |
| `filter` | `IDataFilter \| null` | `undefined` | Active data provider filter to pass to bulk action callbacks |
| `idKey` | `string` | `'id'` | Unique identifier field for row key extraction |
| `datasetRows` | `TDataRow[]` | `undefined` | Optional in-memory filtered dataset rows used to resolve applicable items and keys when `selectAll` is true and `selectedRows` is empty |

- **Feature — Interchangeable Row & Bulk Actions & Rich Context**:
  `IKDatatableAction` definitions are interchangeable between row-level actions and bulk actions (`:rowActions` vs. `:bulkActions` on `KDatatable`). Component types (`KBulkActionsProps`, `TBulkActionsPayload`) are exported from `@katlux/toolkit/types` (and re-exported from `KBulkActions.logic`). For `visible` predicates inside `KBulkActions`, no extra action props are needed: `(rows, selectAll) => boolean` and array-only checks (`rows.length > 0`, `Array.isArray(rows)`, `rows.some(...)`) evaluate against the whole selection, while predicates accessing row fields (`row.status === 'active'`) filter `selectedRows` (or resolved `datasetRows` in `selectAll` mode) per-row via minification-safe `Array` Proxy detection. When invoked via `KBulkActions`, the callback receives `(payload, selectAll, filter)` where `payload` (`TBulkActionsPayload`) is the array of applicable rows, augmented with context properties `isAllSelected`, `selectedRows`, `selectedRowKeys`, `unselectedRows`, `unselectedRowKeys`, and `filter`.

- **Architectural Principle — Client/Server Parity & Developer Responsibility**:
  Katlux components are simple, flexible, and free of arbitrary exceptions:
  - In dataset-scope selection (`selectAllScope="dataset"`) or virtual scrolling mode, when full dataset rows are available in memory (e.g., client-side providers or fully loaded datasets passed via `datasetRows`), `KBulkActions` resolves the non-excluded rows and their `selectedRowKeys` (using `idKey`) into `payload` and evaluates per-row `visible` predicates against them.
  - When operating on unloaded server-side datasets (or when `datasetRows` is not provided), `payload` is passed as `[]` so large datasets are not enumerated into client memory.
  - **It is always safe and recommended** to check `if (isAllSelected)` (or the 2nd `selectAll` argument) and handle query-level mutations using `filter` and `unselectedRows` / `unselectedRowKeys`:
    ```ts
    const bulkActions: IKDatatableAction[] = [
      {
        label: 'Delete',
        type: 'danger',
        action: (selectedRows, isAllSelected, filter) => {
          if (isAllSelected) {
            // Dataset/Server mutation: identical contract for client and server APIs
            dataProvider.deleteWhere({ filter, unselected: selectedRows.unselectedRows })
          } else {
            // Explicit item selection
            selectedRows.forEach(row => dataProvider.deleteItem(row.id))
          }
        }
      }
    ]
    ```
  - Components do **not** invent artificial DOM "visible rows" slices in virtual mode: "visible" rows are merely temporary viewport DOM nodes that shift upon scrolling.
  - **Filter Boundary Invariant**: When active filters change on the provider, selection state (`selectAll = false`, `selectedRows = []`, `unselectedRows = []`) automatically resets so selections never leak between different queries.

- **Example Usage (Pug + DataProvider)**:
```vue
<template lang="pug">
KBulkActions(
  :bulkActions="bulkActions"
  :selectedRows="selectedRows"
  :selectAll="selectAll"
  :unselectedRows="unselectedRows"
  :filter="activeFilter"
  :datasetRows="ordersProvider.allData"
  idKey="id"
)
</template>

<script setup lang="ts">
import { ref } from 'vue'

const ordersProvider = new CFlatClientDataProvider({ pageSize: 20 })
const selectedRows = ref<Record<string, unknown>[]>([])
const unselectedRows = ref<Record<string, unknown>[]>([])
const selectAll = ref(false)
const activeFilter = ref<IDataFilter | null>(null)

const bulkActions: IKDatatableAction[] = [
  {
    label: 'Archive Selected',
    type: 'danger',
    action: (rows, isAllSelected, filter) => {
      if (isAllSelected) console.log('Archive matching filter', filter, rows.unselectedRowKeys)
      else console.log('Archive keys', rows.selectedRowKeys)
    }
  }
]
</script>
```

---

## 2.6. Customizing with Scoped Slots (Pug Examples)
Many components expose data to their slots using scoped variables.
