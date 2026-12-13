## 3.2.1. Vue 3 Integration: `useDataProvider` Composable & Pinia Store Sync

For idiomatic Vue 3 / Nuxt 3 applications, `@katlux/toolkit` provides the `useDataProvider` bridge composable with built-in bidirectional store syncing:

```typescript
import { CFlatClientDataProvider } from '@katlux/providers'
import { useDataProvider } from '#toolkit/composables/useDataProvider'
import { useCatalogStore } from '~/stores/catalog'
import { storeToRefs } from 'pinia'

const provider = new CFlatClientDataProvider({ pageSize: 10 })
provider.setData(users)

// Optional: Pass external Pinia store refs for bidirectional synchronization
const store = useCatalogStore()
const { currentPage, pageSize, filter, sortList } = storeToRefs(store)

// Idiomatic Vue 3 refs with automatic scope disposal (no SSR leaks) and recursion-safe two-way syncing:
const {
    pageData,              // ShallowRef<T[]> (current page data)
    rowCount,              // Ref<number> (exact total, or upper-bound estimate when isRowCountApproximate is true)
    isRowCountApproximate, // Ref<boolean> (true during active server-side encrypted candidate verification before exhaustion)
    rowCountMeta,          // Ref<IRowCountMeta | null> (accuracy, verifiedCount, upperBound, hasMore, refillCapped, refillPagesFetched)
    loading,               // Ref<boolean>
    error,           // Ref<Error | unknown>
    currentPage,     // Ref<number> (synced with Pinia)
    pageSize,        // Ref<number> (synced with Pinia)
    filter,          // Ref<IDataFilter | null> (synced with Pinia)
    sortList,        // Ref<IDataSort[]> (synced with Pinia)
    stateVersion,    // Ref<number> (monotonically increasing counter bridging markRaw providers into Vue computed effects)
    filterSortVersion,// Ref<number> (increments strictly on filter or sort updates)
    setCurrentPage,  // (page: number) => void
    setPageSize,     // (size: number) => void
    setFilter,       // (filter: IDataFilter | null) => void
    setSortList,     // (sortList: IDataSort[]) => void
    refresh,         // (hardRefresh?: boolean) => Promise<void>
    loadPageData,    // (options?: { disableCache?: boolean }) => void
    getState,        // () => IDataProviderState<T>
    setState,        // (partial: Partial<IDataProviderState<T>>) => void
} = useDataProvider(provider, {
    currentPage,
    pageSize,
    filter,
    sortList
})
```

### Why use `useDataProvider`?
1. **Idiomatic Vue Reactivity**: Directly works with `watch()`, `computed()`, and template auto-unwrapping.
2. **Lifecycle Safety**: Subscribes to the provider and automatically cleans up via `onScopeDispose()` when the component unmounts. This completely eliminates SSR memory leaks in Nuxt.
3. **Pinia & URL Store Bridge**: Connect any external refs directly through `options`; bidirectional updates are guarded with internal recursion locks to prevent endless loops.
4. **Component Compatibility**: Katlux components like `KDatatable`, `KCombobox`, and `KProductList` consume `useDataProvider` under the hood when given a provider instance via `:dataProvider="myProvider"`.

---
