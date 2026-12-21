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
| `v-model:currentPage` / `currentPage` / `page` | `number` | `1` | Current active page with two-way sync to provider in paged mode, or derived virtual window page with `scrollToIndex` seeking when `virtualScroll: true` (`page` is supported as an alias, including on initial mount) |
| `v-model:pageSize` / `pageSize` / `itemsPerPage` | `number` | `10` | Items per page with two-way binding (`itemsPerPage` is supported as an alias, including on initial mount) |
| `v-model:selectedRows` / `selectedRows` | `Record<string, unknown>[]` | `[]` | Selected rows array with two-way binding |
| `v-model:selectAll` / `selectAll` | `boolean` | `false` | Select-all boolean state with two-way binding |
| `v-model:unselectedRows` / `unselectedRows` | `Record<string, unknown>[]` | `[]` | Excluded row objects when `selectAll: true` in dataset scope |
| `selectAllScope` | `'page' \| 'dataset'` | `'page'` | Scope for select-all toggle. Automatically defaults/overrides to `'dataset'` when `virtualScroll: true` |
| `v-model:filter` / `filter` | `IDataFilter \| null` | `undefined` | Active data provider filter with two-way sync |
| `virtualScroll` | `boolean` | `false` | Enables virtual DOM windowing for large collections |
| `itemHeight` | `number \| ((row: TDataRow, index: number) => number)` | `60` | Fixed or per-item dynamic height in pixels for virtual window calculations |
| `gap` | `number` | `10` | Gap between items in pixels (combined with `itemHeight` into virtual pitch height) |
| `viewportHeight` | `number` | `500` | Viewport container height in pixels for virtual scroll window |
| `buffer` | `number` | `5` | Extra items rendered above and below the visible viewport |
| `urlPageParam` | `string` | `undefined` | Optional URL query parameter name for syncing controlled pagination with the browser URL |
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

- **Selection Contract, Virtualization & Preset Architecture**:
  - Bulk actions receive `(selectedRows, isAllSelected, filter)`. When `isAllSelected` is true, `selectedRows` is `[]`, and the developer is responsible for executing query-level operations using `filter` and `unselectedRows`.
  - When filters update, selection state (`selectAll`, `selectedRows`, `unselectedRows`) resets cleanly to prevent cross-query leakage.
  - `useKDataIteratorLogic` (via `KDataIterator.global.vue`) owns the single `useVirtualDataset` instance (including `itemHeight + gap` pitch height and grid `columns`) for both paged (`virtualScroll: false`) and virtual (`virtualScroll: true`) modes, passing presentational state and command handlers via `templateProps` to the active preset. Embedded `KPagination` binds in controlled mode (`:currentPage`, `:pageSize`, `:totalItems`, `:urlPageParam`) without `:dataProvider`. In virtual mode, `currentPage` is derived from the active virtual window and seeking via `setCurrentPage` / `:currentPage` invokes `scrollToIndex` without mutating `dp.currentPage` or invalidating virtual window caches. Custom 3rd-party presets overriding `KDataIterator` can consume `templateProps` directly or emit `@update:selectedRows`, `@update:selectAll`, `@update:unselectedRows`, `@update:selectAllScope`, `@update:currentPage`, `@update:pageSize`, `@update:layout`, `@update:columns`, `@update:search`, and `@update:filter` to the global wrapper.

- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#row` | `{ row: Record<string, unknown>, rowActions: IKDatatableAction[] }` | Custom template for each data item |
| `#error` | `{ error: unknown, row?: Record<string, unknown>, retry: () => Promise<void> }` | Custom error fallback rendered for failed virtual window items or failed dataset loads |

---

## 2.4. Trees & Navigation
