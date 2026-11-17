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

- **Feature — Interchangeable Row & Bulk Actions & Rich Context**:
  `IKDatatableAction` definitions are interchangeable between row-level actions and bulk actions (`:rowActions` vs. `:bulkActions` on `KDatatable`). For `visible` predicates inside `KBulkActions`, no extra action props are needed: `(rows, selectAll) => boolean` and array-only checks (`rows.length > 0`, `Array.isArray(rows)`, `rows.some(...)`) evaluate against the whole selection, while predicates accessing row fields (`row.status === 'active'`) filter `selectedRows` per-row via minification-safe `Array` Proxy detection. When invoked via `KBulkActions`, the callback receives `(payload, selectAll, filter)` where `payload` is the array of applicable rows, augmented with context properties `isAllSelected`, `selectedRows`, `selectedRowKeys`, `unselectedRows`, `unselectedRowKeys`, and `filter`.

- **Architectural Principle — Client/Server Parity & Developer Responsibility**:
  Katlux components are simple, flexible, and free of arbitrary exceptions. Data providers behave identically whether running on client-side or server-side:
  - In dataset-scope selection or virtual scrolling mode, `payload` is passed as `[]` because large datasets cannot and should not be enumerated into client memory.
  - **It is the developer's responsibility** to check `if (isAllSelected)` (or the 2nd `selectAll` argument) and handle query-level mutations using `filter` and `unselectedRows`:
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

---

## 2.6. Customizing with Scoped Slots (Pug Examples)
Many components expose data to their slots using scoped variables.
