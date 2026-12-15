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
| `v-model:currentPage` / `currentPage` / `page` | `number` | `1` | Current active page with two-way binding (`page` is supported as an alias, including on initial mount) |
| `v-model:pageSize` / `pageSize` / `itemsPerPage` | `number` | `10` | Items per page with two-way binding (`itemsPerPage` is supported as an alias, including on initial mount) |
| `v-model:selectedRows` / `selectedRows` | `Record<string, unknown>[]` | `[]` | Selected rows array with two-way binding |
| `v-model:selectAll` / `selectAll` | `boolean` | `false` | Select-all boolean state with two-way binding |
| `v-model:unselectedRows` / `unselectedRows` | `Record<string, unknown>[]` | `[]` | Excluded row objects when `selectAll: true` in dataset scope |
| `selectAllScope` | `'page' \| 'dataset'` | `'page'` | Scope for select-all toggle. Defaults to `'dataset'` when `virtualScroll: true` |
| `v-model:filter` / `filter` | `IDataFilter \| null` | `undefined` | Active data provider filter with two-way sync |
| `v-model:layout` / `layout` | `'list' \| 'grid'` | `'list'` | Item layout mode with two-way sync |
| `v-model:columns` / `columns` | `number \| string` | `3` | Number of grid columns when `layout` is `'grid'` |
| `showLayoutToggle` | `boolean` | `false` | Renders built-in List / Grid layout switcher controls |

- **Events / Emits**:
| Event | Payload | Description |
| --- | --- | --- |
| `@update:currentPage` | `(page: number)` | Emitted when page changes |
| `@update:pageSize` | `(size: number)` | Emitted when page size changes |
| `@update:search` | `(search: string)` | Emitted when search changes |
| `@update:selectedRows`| `(rows: Record<string, unknown>[])` | Emitted when selection changes |
| `@update:selectAll` | `(all: boolean)` | Emitted when selectAll toggles |
| `@update:selectAllScope`| `(scope: 'page' \| 'dataset')` | Emitted when selectAllScope changes |
| `@update:unselectedRows`| `(rows: Record<string, unknown>[])` | Emitted when unselectedRows changes |
| `@update:filter` | `(filter: IDataFilter \| null)` | Emitted when filter changes |
| `@update:layout` | `(layout: 'list' \| 'grid')` | Emitted when layout switches between `'list'` and `'grid'` |
| `@update:columns` | `(columns: number)` | Emitted when grid column count changes |

- **Selection Contract & Filter Boundary**:
  - Bulk actions receive `(selectedRows, isAllSelected, filter)`. When `isAllSelected` is true, `selectedRows` is `[]`, and the developer is responsible for executing query-level operations using `filter` and `unselectedRows`.
  - When filters update, selection state (`selectAll`, `selectedRows`, `unselectedRows`) resets cleanly to prevent cross-query leakage.

- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#row` | `{ row: Record<string, unknown>, rowActions: IKDatatableAction[] }` | Custom template for each data item |
| `#error` | `{ error: unknown, row?: Record<string, unknown>, retry: () => Promise<void> }` | Custom error fallback rendered for failed virtual window items or failed dataset loads |

---

## 2.4. Trees & Navigation
