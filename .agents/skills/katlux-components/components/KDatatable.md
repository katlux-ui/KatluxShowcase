### `KDatatable`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Reactive data engine |
| `visibleFields` | `string[]` | `null` | Array of keys to show (null = all) |
| `columnHeaders` | `Record<string, string>` | `{}` | Maps field keys to human-readable labels |
| `columnWidths` | `Record<string, string>` | `{}` | Maps field keys to CSS widths |
| `rowActions` | `IKDatatableAction[]` | `[]` | Per-row action buttons |
| `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows. **Automatically enables multi-selection checkboxes** on rows and the header select-all toggle when provided |
| `cellSlots` | `Record<string, Slot | Component | Function>` | `undefined` | Custom cell slots map (alternative to template slots) |
| `headerSlots` | `Record<string, Slot | Component | Function>` | `undefined` | Custom header slots map (alternative to template slots) |
| `emptyStateText` | `string` | `'no result'` | Message when dataset is empty |
| `emptyFilterStateText`| `string` | `'no result found for filter'` | Message when filtered dataset is empty |
| `v-model:currentPage` / `currentPage` | `number` | `undefined` | Current page number with two-way sync to provider in paged mode, or derived virtual window page with `scrollToIndex` seeking when `virtualScroll: true` |
| `v-model:pageSize` / `pageSize` | `number` | `undefined` | Page size number with two-way sync to provider |
| `v-model:filter` / `filter` | `IDataFilter \| null` | `undefined` | Active filter object with two-way sync |
| `v-model:sortList` / `sortList` | `IDataSort[]` | `undefined` | Active sort definitions with two-way sync |
| `v-model:selectedRows` / `selectedRows`| `Record<string, unknown>[]` | `[]` | Array of currently selected row objects (preserved across page changes) |
| `v-model:selectAll` / `selectAll` | `boolean` | `false` | Header select-all boolean state |
| `v-model:unselectedRows` / `unselectedRows` | `Record<string, unknown>[]` | `[]` | Excluded row objects when `selectAll: true` in dataset scope |
| `selectAllScope` | `'page' \| 'dataset'` | `'page'` | Scope for header select-all toggle. Automatically defaults/overrides to `'dataset'` when `virtualScroll: true` |
| `virtualScroll` | `boolean` | `false` | Enables virtual DOM windowing and sticky headers for large datasets |
| `itemHeight` | `number \| ((row: TDataRow, index: number) => number)` | `40` (default) / `50` (modern) | Row height in pixels (or dynamic per-row callback) for virtual scroll window calculations |
| `viewportHeight` | `number` | `500` | Viewport container height in pixels for virtual scroll window |
| `buffer` | `number` | `5` | Buffer rows rendered above and below the viewport |

- **Events / Emits**:
| Event | Payload | Description |
| --- | --- | --- |
| `@update:currentPage` | `(page: number)` | Emitted when page changes |
| `@update:pageSize` | `(size: number)` | Emitted when page size changes |
| `@update:filter` | `(filter: IDataFilter \| null)` | Emitted when filter changes |
| `@update:sortList` | `(sortList: IDataSort[])` | Emitted when sorting changes |
| `@update:selectedRows` | `(rows: Record<string, unknown>[])` | Emitted when selectedRows changes |
| `@update:selectAll` | `(all: boolean)` | Emitted when selectAll state changes |
| `@update:unselectedRows` | `(rows: Record<string, unknown>[])` | Emitted when unselectedRows changes |
| `@update:selectAllScope` | `(scope: 'page' \| 'dataset')` | Emitted when selectAllScope changes |

> [!NOTE]
> **Component-Level Selection Architecture (Option B)**:
> - **Pure Headless DataProvider**: DataProviders are strictly headless data services (fetching, sorting, filtering, caching, pagination) and contain **zero selection state**. This ensures multiple components (e.g. Datatable and Combobox, or multiple Datatables) can safely share the same data provider instance without selection crosstalk.
> - **Multi-Page Selection Retention**: Navigating across pages via pagination does NOT reset `selectedRows`. Selections across multiple pages are retained until explicitly deselected or cleared.
> - **Select All Scope (`selectAllScope: 'page' | 'dataset'`)**:
>   - `'page'` (Default): The header checkbox selects only the visible page rows and adds them to `selectedRows`. Navigating to another page keeps previous selections.
>   - `'dataset'`: The header checkbox sets `selectAll = true` as a fast flag without duplicating thousands/millions of records in memory. Deselected rows are recorded in `unselectedRows`, turning the header checkbox into an indeterminate state (`isIndeterminate: true`). Clicking select-all again clears all selections.
>   - **Virtual Scrolling Incompatibility & Override**: Virtual scrolling renders a continuous window without discrete pages. Therefore, when `virtualScroll: true`, `selectAllScope` automatically defaults to `'dataset'`. If `selectAllScope="page"` is explicitly set with `virtualScroll: true`, `KDatatable` logs a console warning and automatically overrides the scope to `'dataset'`.
>   - **Bulk Actions Contract & Client/Server Parity**: When `selectAllScope="dataset"` or `virtualScroll: true` is active and all matching rows are available in memory (client-side providers or fully loaded datasets), `KDatatable` forwards `idKey` and the in-memory dataset rows to `KBulkActions` so bulk action handlers receive the non-excluded items and `selectedRowKeys` alongside `isAllSelected`, `unselectedRows`, `unselectedRowKeys`, and `filter`. For unloaded server-side datasets, `selectedRows` is passed as `[]` with `isAllSelected: true`, `unselectedRows`, `unselectedRowKeys`, and `filter` so handlers can perform query-level operations (`dataProvider.deleteWhere({ filter, unselected: selectedRows.unselectedRows })`).
>   - **Filter Boundary Invariant**: When active filters change on the provider, selection state (`selectAll = false`, `selectedRows = []`, `unselectedRows = []`) automatically resets so selections never leak across different queries.
>   - **Tree Selection & Symmetric Cascading**: When bound to a tree DataProvider (`CTreeClientDataProvider`, `CTreeServerDataProvider`, etc.), row checkboxes support tri-state `indeterminate` indicators (`isRowIndeterminate`) when only a subset of children are selected, symmetric parent/child cascading (checking all loaded children promotes the parent when no unloaded children remain; unchecking a child unchecks ancestors), and automatic propagation to unloaded server-side children as they expand or page in.
>
> - **Virtualization & Preset Architecture**: `useKDatatableLogic` (via `KDatatable.global.vue`) owns the single `useVirtualDataset` instance for both paged (`virtualScroll: false`) and virtual (`virtualScroll: true`) modes, passing presentational state and command handlers via `templateProps` to the active preset (`default` or `modern`). Embedded `KPagination` binds in controlled mode (`:currentPage`, `:pageSize`, `:totalItems`, `:urlPageParam`) without `:dataProvider`. In virtual mode, `currentPage` is derived from the active virtual window and seeking via `setCurrentPage` / `:currentPage` invokes `scrollToIndex` without mutating `dp.currentPage` or invalidating virtual window caches. When a virtual window fetch or initial load fails, failed rows (`row.__error`) and empty error states render an accessible alert banner with a Retry action (or the `#error` slot). Custom 3rd-party presets overriding `KDatatable` can consume `templateProps` directly or emit `@update:selectedRows`, `@update:selectAll`, `@update:unselectedRows`, `@update:selectAllScope`, `@update:currentPage`, and `@update:pageSize` to the global wrapper.
>
> **Mobile Responsiveness**: The datatable container provides native horizontal scrolling with touch scrolling support (`-webkit-overflow-scrolling: touch`) and `white-space: nowrap` on cells to prevent columns from collapsing awkwardly on small screens. Below `768px`, the table footer automatically stacks vertically to keep bulk actions and pagination cleanly separated.

- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#cell-[field]` | `{ row: Record<string, unknown>, value: unknown }` | Custom cell renderer |
| `#header-[field]`| `{ field: string }` | Custom header renderer |
| `#error` | `{ error: unknown, row?: Record<string, unknown>, retry: () => Promise<void> }` | Custom error fallback rendered for failed virtual rows or failed dataset loads |

---

### Example: Progressive Batch Ingestion (`batchSize: 50`)
Load large datasets progressively in chunks while displaying Batch 1 immediately to ensure zero UI delay:

```vue
<template lang="pug">
.batch-status-panel(v-if="provider.isBatchLoading")
  span.badge Loading batches in background...
  span.progress {{ provider.batchProgress?.loaded }} / {{ provider.batchProgress?.total }} rows ({{ provider.batchProgress?.percent }}%)

KDatatable(
  :dataProvider="provider"
  :visibleFields="['id', 'name', 'email', 'role', 'city']"
  :columnHeaders="{ id: 'ID', name: 'Full Name', email: 'Email', role: 'Role', city: 'City' }"
)
</template>

<script setup lang="ts">
import { CAPIFlatClientDataProvider, ECacheStrategy } from '@katlux/providers'

// Client-side provider with sequential batch streaming
const provider = new CAPIFlatClientDataProvider({
  pageSize: 10,
  batchSize: 50, // Fetches ?pageNumber=1&pageSize=50 immediately, then streams remaining batches
  cacheStrategy: ECacheStrategy.ServerSession,
  onBatchLoaded: (event) => {
    console.log(`Batch ${event.pageNumber} ingested: ${event.totalLoaded}/${event.rowCount} rows`)
  }
})
provider.setAPIUrl('/api/exampleDataList')
</script>
```
