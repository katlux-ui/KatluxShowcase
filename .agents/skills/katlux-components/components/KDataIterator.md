### `KDataIterator`
- **Purpose**: Flexible list iterator with support for custom row templates, pagination, and bulk actions.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Reactive data engine |
| `rowActions` | `IKDatatableAction[]` | `[]` | Per-row action buttons |
| `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows |
| `visibleFields` | `string[]` | `null` | Array of keys to expose |
| `loading` | `boolean` | `false` | Manual loading state toggle |
| `v-model:search` / `search` | `string` | `''` | Search string with two-way binding |
| `v-model:page` / `v-model:currentPage` / `page` | `number` | `1` | Current page with two-way binding |
| `v-model:itemsPerPage` / `v-model:pageSize` / `itemsPerPage` | `number` | `10` | Items per page with two-way binding |
| `v-model:selectedRows` / `selectedRows` | `Record<string, unknown>[]` | `[]` | Selected rows array with two-way binding |
| `v-model:selectAll` / `selectAll` | `boolean` | `false` | Select-all boolean state with two-way binding |
| `v-model:unselectedRows` / `unselectedRows` | `Record<string, unknown>[]` | `[]` | Excluded row objects when `selectAll: true` in dataset scope |
| `selectAllScope` | `'page' \| 'dataset'` | `'page'` | Scope for select-all toggle. Defaults to `'dataset'` when `virtualScroll: true` |
| `v-model:filter` / `filter` | `IDataFilter \| null` | `undefined` | Active data provider filter with two-way sync |

- **Events / Emits**:
| Event | Payload | Description |
| --- | --- | --- |
| `@update:page` | `(page: number)` | Emitted when page changes |
| `@update:currentPage` | `(page: number)` | Emitted when page changes |
| `@update:itemsPerPage`| `(size: number)` | Emitted when page size changes |
| `@update:pageSize` | `(size: number)` | Emitted when page size changes |
| `@update:search` | `(search: string)` | Emitted when search changes |
| `@update:selectedRows`| `(rows: Record<string, unknown>[])` | Emitted when selection changes |
| `@update:selectAll` | `(all: boolean)` | Emitted when selectAll toggles |
| `@update:selectAllScope`| `(scope: 'page' \| 'dataset')` | Emitted when selectAllScope changes |
| `@update:unselectedRows`| `(rows: any[])` | Emitted when unselectedRows changes |
| `@update:filter` | `(filter: IDataFilter \| null)` | Emitted when filter changes |

- **Selection Contract & Filter Boundary**:
  - Bulk actions receive `(selectedRows, isAllSelected, filter)`. When `isAllSelected` is true, `selectedRows` is `[]`, and the developer is responsible for executing query-level operations using `filter` and `unselectedRows`.
  - When filters update, selection state (`selectAll`, `selectedRows`, `unselectedRows`) resets cleanly to prevent cross-query leakage.

- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#row` | `{ row: Record<string, unknown>, rowActions: IKDatatableAction[] }` | Custom template for each data item |

---

## 2.4. Trees & Navigation
