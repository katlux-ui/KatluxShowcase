## 3.2.2. Vue 3 Integration: `useVirtualDataset` Composable

The `useVirtualDataset` composable is the unified high-performance virtualization bridge in `@katlux/toolkit`. It unites headless Katlux data providers (`ADataProvider`), DOM viewport windowing (`useVirtualScroll`), row delivery caching, and off-screen encryption retention into a single compile-safe composable.

Preset components (`KDatatable`, `KDataIterator`, or custom list/grid components) consume `useVirtualDataset` to render tens of thousands of records at 60 FPS without duplicating viewport or caching logic.

---

### Import
```typescript
import { useVirtualDataset } from '#toolkit/composables/useVirtualDataset'
```

---

### Options Interface (`IUseVirtualDatasetOptions<T>`)

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `provider` | `ADataProvider \| Ref<ADataProvider \| null> \| null` | `undefined` | Standalone Katlux data provider instance |
| `items` | `T[] \| Ref<T[]> \| null` | `undefined` | Static or local array of items (fallback if no provider is provided) |
| `itemHeight` | `number \| Ref<number> \| (() => number)` | `40` | Fixed or dynamic item row height in pixels |
| `viewportHeight` | `number \| Ref<number> \| (() => number)` | `500` | Height of the scroll container viewport in pixels |
| `buffer` | `number \| Ref<number>` | `5` | Overscan row buffer above and below visible window |
| `virtualScroll` | `boolean \| Ref<boolean>` | `true` | When `false`, disables windowing and serves regular paginated `pageData` |
| `scrollContainerRef` | `Ref<HTMLElement \| null>` | `undefined` | DOM container element to monitor scroll events |
| `pageSize` | `Ref<number> \| number` | `20` | Page size for internal client provider fallback |
| `currentPage` | `Ref<number> \| number` | `1` | External current page binding |
| `filter` | `Ref<IDataFilter \| null>` | `undefined` | Two-way reactive filter binding |
| `sortList` | `Ref<IDataSort[]>` | `undefined` | Two-way reactive sort list binding |
| `selectedRows` | `Ref<T[]>` | `ref([])` | Two-way bound array of selected row objects |
| `selectAll` | `Ref<boolean>` | `ref(false)` | Two-way bound select-all boolean state |
| `unselectedRows` | `Ref<T[]>` | `ref([])` | Two-way bound excluded rows when in dataset scope |
| `selectAllScope` | `Ref<'page' \| 'dataset'> \| 'page' \| 'dataset'` | `'dataset'` | Select-all scope (defaults to `'dataset'` for virtual scrolling) |
| `idKey` | `string` | `'id'` | Unique row identifier property name |

---

### Return Interface (`IUseVirtualDatasetReturn<T>`)

| Property | Type | Description |
| :--- | :--- | :--- |
| `visibleRows` | `ComputedRef<T[]>` | Sliced array of currently visible rows for the viewport |
| `totalCount` | `ComputedRef<number>` | Total records in dataset (filtered or unfiltered) |
| `topSpacerHeight` | `ComputedRef<number>` | Height (px) for top spacer element to balance scrollbar |
| `bottomSpacerHeight` | `ComputedRef<number>` | Height (px) for bottom spacer element to balance scrollbar |
| `startIndex` | `ComputedRef<number>` | Zero-based index of first row in visible window |
| `endIndex` | `ComputedRef<number>` | Zero-based index of last row in visible window |
| `loading` | `Ref<boolean>` | True when provider is fetching data from API/backend |
| `initialLoad` | `Ref<boolean>` | True during initial load |
| `error` | `Ref<any>` | Any error returned from the provider or a failed virtual window fetch (failed window pages emit `{ __error: true, __skeleton: false, error }` rows instead of permanent skeletons until cleared/retried via `invalidateCache()`) |
| `dpBridge` | `IUseDataProviderReturn<T>` | Underlying `useDataProvider` instance |
| `activeProvider` | `ComputedRef<ADataProvider \| null>` | The active resolved `ADataProvider` instance |
| `selectedRows` | `Ref<T[]>` | Selected row objects |
| `selectAll` | `Ref<boolean>` | Select-all header boolean |
| `unselectedRows` | `Ref<T[]>` | Deselected rows when `selectAll: true` in dataset mode |
| `isRowSelected` | `(row: T) => boolean` | Helper function to check if a row is selected (supports tree parent/child cascading) |
| `isRowIndeterminate` | `(row: T) => boolean` | Returns `true` for tree parent nodes when only a subset of children are selected or unloaded server children remain |
| `isIndeterminate` | `ComputedRef<boolean>` | Header select-all indeterminate state |
| `toggleRow` | `(row: T) => void` | Toggles selection state of a specific row with symmetric parent/child tree cascading and unloaded server child propagation |
| `toggleSelectAll` | `() => void` | Toggles header select-all state |
| `clearSelection` | `() => void` | Clears all selections |
| `activeRowIndex` | `Ref<number>` | Focused row index for keyboard accessibility |
| `setActiveRowIndex` | `(idx: number) => void` | Sets keyboard focused row index |
| `handleKeyNavigation` | `(event: KeyboardEvent) => boolean` | Handles ArrowUp, ArrowDown, PageUp, PageDown |
| `onScroll` | `(event: Event) => void` | Event handler to bind to the scroll container |
| `scrollToIndex` | `(index: number) => void` | Scrolls container directly to a specific row index |
| `invalidateCache` | `() => void` | Evicts the in-memory row delivery cache |

---

### Usage in Custom Preset Component (`KDatatable.vue`)

Preset components should use `useVirtualDataset` to handle all viewport windowing, row delivery caching, and selection state with zero boilerplate:

```vue
<template lang="pug">
.k-datatable(:ref="containerRef" @scroll="virtual.onScroll" :style="{ maxHeight: `${viewportHeight}px`, overflowY: 'auto' }")
  table
    thead
      tr
        th(v-if="multiSelect")
          KCheckbox(:modelValue="virtual.selectAll.value" @update:modelValue="virtual.toggleSelectAll")
        th(v-for="col in columns" :key="col.field" @click="toggleSort(col.field)")
          | {{ col.title }}
    tbody
      // 1. Top Spacer preserves correct scrollbar height
      tr.spacer-top(v-if="virtualScroll && virtual.topSpacerHeight.value > 0")
        td(:colspan="colSpan" :style="{ height: `${virtual.topSpacerHeight.value}px`, padding: 0 }")

      // 2. Visible Window Rows
      tr(
        v-for="(row, idx) in virtual.visibleRows.value"
        :key="row[idKey] || (virtual.startIndex.value + idx)"
        :class="{ 'is-selected': virtual.isRowSelected(row), 'is-active': virtual.activeRowIndex.value === (virtual.startIndex.value + idx) }"
      )
        td(v-if="multiSelect")
          KCheckbox(:modelValue="virtual.isRowSelected(row)" :indeterminate="virtual.isRowIndeterminate(row)" @update:modelValue="virtual.toggleRow(row)")
        td(v-for="col in columns" :key="col.field")
          slot(:name="`cell-${col.field}`" :row="row" :value="row[col.field]")
            | {{ row[col.field] }}

      // 3. Bottom Spacer preserves correct scrollbar height
      tr.spacer-bottom(v-if="virtualScroll && virtual.bottomSpacerHeight.value > 0")
        td(:colspan="colSpan" :style="{ height: `${virtual.bottomSpacerHeight.value}px`, padding: 0 }")
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useVirtualDataset } from '#toolkit/composables/useVirtualDataset'

const props = withDefaults(defineProps<{
  dataProvider?: any
  items?: any[]
  virtualScroll?: boolean
  itemHeight?: number
  viewportHeight?: number
  multiSelect?: boolean
  idKey?: string
}>(), {
  virtualScroll: true,
  itemHeight: 40,
  viewportHeight: 500,
  multiSelect: false,
  idKey: 'id'
})

const containerRef = ref<HTMLElement | null>(null)

// Single composable binds provider, viewport windowing, selection, and caching:
const virtual = useVirtualDataset({
  provider: () => props.dataProvider,
  items: () => props.items,
  itemHeight: () => props.itemHeight,
  viewportHeight: () => props.viewportHeight,
  virtualScroll: () => props.virtualScroll,
  scrollContainerRef: containerRef,
  idKey: props.idKey
})
</script>
```

---

### Architectural Invariants

1. **Zero-Proxy Reactivity Overhead (`markRaw`)**:
   `ADataProvider` explicitly sets `__v_skip = true` on internal datasets to prevent Vue reactive proxies on 100,000+ items. `useVirtualDataset` tracks `dpBridge.stateVersion` and `filterSortVersion` tokens, ensuring reactive updates without compromising memory or performance.
2. **Transparent Row Delivery Cache**:
   Maintains a rolling `Map<number, T>` of delivered rows to avoid redundant queries when scrolling back and forth.
3. **Encryption Retention**:
   Off-screen encrypted items remain ciphertexts until scrolled into the visible window, keeping client RAM secure and lightweight.
4. **Side-Channel Window Slicing (`resolveRangeRows`)**:
   `useVirtualDataset` resolves and decrypts visible window slices via `dataProvider.resolveRangeRows(startIndex, endIndex)` without calling `dp.setCurrentPage()` or mutating `dp.currentPage` or `dp.pageData`. This isolates virtual scrolling from external `<KPagination>` components and URL query synchronization.
5. **Progressive Virtual Accumulation**:
   When used with paginated API or server providers (`CAPIFlatClientDataProvider`, `CFlatServerDataProvider`, `CAPIFlatServerDataProvider`), `useVirtualDataset` monitors visible window boundaries and triggers `dp.loadMore()` whenever visible rows approach unretrieved pages (`end > datasetItems.length && dp.hasMore`). Providers accumulate incoming pages into `allData` with `idKey` deduplication, preserving earlier pages in the virtual list without rendering blank windows or mutating `dp.currentPage`.
6. **Deduplicated Visible-Window Fetch Queue & Stale Cancellation**:
   Pending window fetches are deduplicated in a `Set` (`pendingPages`) separated from loaded (`loadedPages`) and in-flight (`inFlightPage`) state. Whenever the visible range changes (e.g. during fast scrolling or scrollbar dragging), stale out-of-view pages are pruned from the queue and any stale out-of-view in-flight fetch is aborted via `AbortController` (discarding its obsolete result) so the currently visible window loads immediately without waiting on obsolete requests.
