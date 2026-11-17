# BUG-083: `useVirtualDataset`: Stale Row Cache on `setData()` with Unkeyed Generation (`deliveredRowsCache` Missing Version Key)

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Virtual Dataset Data Integrity Defect) |
| **Package** | `@katlux/toolkit` |
| **Subsystem** | Virtualization Composables (`useVirtualDataset`) |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External audit of virtual dataset state synchronization identified a silent cache poisoning defect when updating dataset rows with existing IDs:

1. **`deliveredRowsCache` Keyed Exclusively by Row ID (`useVirtualDataset.ts:353-375`)**:
   - In `useVirtualDataset.ts`:
     ```typescript
     const deliveredRowsCache = shallowRef<Map<any, T>>(new Map())
     ...
     watch(pageRows, (rows) => {
         if (Array.isArray(rows) && rows.length > 0) {
             const idKey = rowIdKey.value
             const nextCache = new Map(deliveredRowsCache.value)
             for (const r of rows) {
                 const id = (r as any)?.[idKey] ?? (r as any)?.id ?? (r as any)?._id
                 if (id !== undefined && id !== null) {
                     nextCache.set(id, r)
                 }
             }
             deliveredRowsCache.value = nextCache
             ...
     ```
   - In `displayRows` (lines 517-535):
     ```typescript
     const id = (item as any)?.[idKey] ?? (item as any)?.id ?? (item as any)?._id
     if (id !== undefined && id !== null && cache.has(id)) {
         return cache.get(id)!
     }
     ```
   - `deliveredRowsCache` stores previously loaded rows purely by `id`.

2. **`invalidateCache()` Never Invoked on In-Place `setData()` or Mutations (`useVirtualDataset.ts:506-515`)**:
   - `invalidateCache()` is only triggered when filter, sortList, or provider instance changes:
     ```typescript
     watch([dpBridge.filter, dpBridge.sortList, dpBridge.filterSortVersion], () => {
         invalidateCache()
     })
     watch(() => dpBridge.rawProvider, () => {
         invalidateCache()
     })
     ```
   - When an application executes `dataProvider.setData(updatedRows)` (or receives optimistic updates, batch mutations, or websocket pushes) where records share the same primary keys (`id`), neither `filter` nor `sortList` changes.
   - `deliveredRowsCache` retains the stale objects from the previous dataset state.
   - Because `displayRows` prioritizes `cache.get(id)`, `KDatatable` continues to render the stale cached row data instead of the fresh records provided via `setData()`.

---

## 2. Root Cause Analysis

- **Missing Data Version Cache Invalidation**:
  - `useVirtualDataset` tracks `dpBridge.stateVersion`, but does not key cached rows by data version, nor does it invalidate or merge `deliveredRowsCache` when `stateVersion` increments without a filter change.

---

## 3. Required Remediation

1. **Version-Keyed or Version-Purged Row Cache**:
   - In `useVirtualDataset.ts`, track `dpBridge.stateVersion` in cache invalidation:
     ```typescript
     watch([dpBridge.stateVersion], () => {
         // Either purge cache or invalidate entries whose object identity has changed
         invalidateCache()
     })
     ```
   - Alternatively, key entries in `deliveredRowsCache` by composite key `${dpBridge.stateVersion.value}:${id}` so stale versions are never returned.
2. **Add Regression Test**:
   - Create a test verifying that calling `dataProvider.setData()` with modified fields for existing IDs immediately causes `displayRows` in `useVirtualDataset` to reflect the updated values.

---

## 4. Acceptance Criteria

- [x] Calling `setData()` with modified records sharing existing IDs immediately updates `displayRows`.
- [x] `deliveredRowsCache` is invalidated or version-checked on `stateVersion` changes.
- [x] Dedicated unit test in `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.spec.ts` verifies `setData()` with identical IDs updates rendered rows.

