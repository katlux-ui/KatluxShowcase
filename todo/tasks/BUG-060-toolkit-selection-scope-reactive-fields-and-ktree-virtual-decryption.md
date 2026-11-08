# [BUG-060] Toolkit Selection Scope & Reactivity Gaps (`useVirtualDataset` Filtered `isAllSelected`, Non-Reactive `dataProvider.fields`, and `KTree` Virtual Encrypted Nodes)

- **Status**: `Todo`
- **Priority**: `P1`
- **Package**: `@katlux/toolkit`
- **Created**: `2026-11-08`

## 1. Summary & Context

Auditing the Toolkit virtual scroll, selection, and reactivity layer (`Section B5`, `B6`, and `D1`) revealed three remaining functional bugs:

1. **Dataset-scoped "Select All" leaves `selectedRows` empty for client providers and treats unfiltered `selectAll` state as covering filtered views (`B6`)**:
   - In [`useVirtualDataset.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts#L566-L581), when `effectiveSelectAllScope.value === 'dataset'` (which is forced whenever `virtualScroll: true`), `handleSelectAll()` sets `selectAll.value = true` and `selectedRows.value = []`.
   - Even when the underlying provider is a client provider (`CFlatClientDataProvider` / `CTreeClientDataProvider`) where all matching rows (`datasetItems.value`) are already loaded in memory, `selectedRows.value` is emptied to `[]`. Consequently, existing consumer `bulkActions` handlers that iterate over the first argument `rows` receive an empty array `[]` (only logging a `console.warn` in [`KBulkActions.logic.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/components/KBulkActions/KBulkActions.logic.ts#L163-L165)) and silently perform no action.
   - Additionally, in [`useVirtualDataset.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts#L545-L552), `isAllSelected` in `dataset` scope only checks `selectAll.value === true && unselectedRows.value.length === 0` without accounting for whether a filter was applied after selection or whether `selectedRows` contains all filtered rows.
2. **Non-reactive `props.dataProvider.fields` reads in `KDatatable` (default and modern presets) (`B5`)**:
   - In [`KDatatable.vue` (default)](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue#L20-L59) and [`KDatatable.vue` (modern)](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue#L26-L54) (as well as `totalColspan` at `L266`), when `props.visibleFields` is omitted, the template and `totalColspan` read `(props.dataProvider as any)?.fields` directly on a `__v_skip`-marked `ADataProvider` instance without touching `dpStateVersion.value`. Because `ADataProvider.fields` is populated asynchronously when the first page of data arrives, a table without explicit `visibleFields` may not re-evaluate its columns unless another reactive ref happens to change at the same time.
3. **`KTree` in `virtualScroll` mode reads raw `dp.allVisibleRows`, bypassing `_decryptedNodeMap` on encrypted `CTreeClientDataProvider` (`B5` / `D1`)**:
   - In [`KTree.vue`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue#L177-L190), `treeRows` reads `dp.allVisibleRows` (`CTreeClientDataProvider.ts:207-210`), which returns `this.visibleNodes.map(n => n.data)` containing raw encrypted ciphertext envelopes rather than substituting decrypted nodes from `_decryptedNodeMap` or triggering lazy decryption for the visible window.

## 2. Affected Files

- `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`
- `packages/katlux-toolkit/src/runtime/components/KBulkActions/KBulkActions.logic.ts`
- `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue`
- `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue`
- `packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue`
- `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`

## 3. Acceptance Criteria

- [ ] When `effectiveSelectAllScope === 'dataset'` and all dataset items are materialized in memory on the client (e.g., `datasetItems.value` has no `.__virtualPlaceholder` items), populate `selectedRows.value` (or resolve `applicableRows` in `KBulkActions` from materialized items minus `unselectedRows`) so `bulkActions` handlers iterating over `rows` work seamlessly without breaking backward compatibility.
- [ ] Expose reactive `dpFields` (derived via `dpStateVersion.value`) from `useDataProvider` / `useVirtualDataset` and use it in default and modern `KDatatable.vue` instead of reading `props.dataProvider.fields` directly in the template and `totalColspan`.
- [ ] In `CTreeClientDataProvider.allVisibleRows` (and `KTree.vue` virtual scroll mode), return decrypted node data from `_decryptedNodeMap` when available and trigger window decryption for visible virtual tree nodes.
- [ ] Add unit tests covering:
  1. `KDatatable` + `KBulkActions` in `virtualScroll: true` mode executing a legacy `action(rows)` callback that iterates `rows`.
  2. `KDatatable` mounted without `visibleFields` prop where `dataProvider.fields` is populated asynchronously.
  3. `KTree` in `virtualScroll: true` mode bound to an encrypted `CTreeClientDataProvider`.

