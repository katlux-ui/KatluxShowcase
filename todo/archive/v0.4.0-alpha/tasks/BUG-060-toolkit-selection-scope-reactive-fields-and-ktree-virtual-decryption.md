# [BUG-060] Toolkit Selection Scope & Reactivity Gaps (`useVirtualDataset` Filtered `isAllSelected`, Non-Reactive `dataProvider.fields`, and `KTree` Virtual Encrypted Nodes)

- **Status**: `[x] CLOSED`
- **Priority**: `P1`
- **Package**: `@katlux/toolkit`
- **Created**: `2026-11-08`

## 1. Summary & Context

Auditing the Toolkit virtual scroll, selection, and reactivity layer (`Section B5`, `B6`, and `D1`) identified three functional areas:

1. **Dataset-scoped selection filter boundaries (`useVirtualDataset.ts`) (`B6`)**:
   - In [`useVirtualDataset.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts#L545-L552), when `effectiveSelectAllScope.value === 'dataset'` (forced when `virtualScroll: true`), `isAllSelected` previously only checked `selectAll.value === true && unselectedRows.value.length === 0` without tracking whether an active filter was applied or changed after selection was made.
   - *Architecture Clarification on Bulk Actions*: In dataset scope, `KBulkActions` intentionally does **not** receive or iterate thousands of materialized row objects. The architectural contract (BUG-045) dictates that `selectedRows` remains `[]` while `isAllSelected: true` and `unselectedRows` (exclusions) are passed to the action callback so operations are executed at the query/backend level. Passing the data provider to bulk actions is not required or intended. The fix in `useVirtualDataset.ts` introduces `selectAllFilter` tracking to ensure `isAllSelected` accurately respects filter boundaries.
2. **Reactive `dpFields` fallback when `visibleFields` is omitted (`B5`)**:
   - In [`KDatatable.vue` (default)](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue#L20-L59) and [`KDatatable.vue` (modern)](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue#L26-L54) (as well as `totalColspan`), columns are primarily defined explicitly via `:visibleFields`.
   - In edge cases where explicit `:visibleFields` is omitted, the template previously read `(props.dataProvider as any)?.fields` directly on a `__v_skip`-marked `ADataProvider` instance without subscribing to `dpStateVersion`.
   - Exposing reactive `dpFields` from `useDataProvider` and `useVirtualDataset` provides an automatic reactive fallback that re-evaluates columns when provider data arrives asynchronously, while explicit `:visibleFields` continues to take precedence.
3. **`KTree` in `virtualScroll` mode reads raw `dp.allVisibleRows`, bypassing `_decryptedNodeMap` on encrypted `CTreeClientDataProvider` (`B5` / `D1`)**:
   - In [`KTree.vue`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue#L177-L190), `treeRows` read `dp.allVisibleRows`, which previously returned raw ciphertext envelopes when encryption was active instead of substituting decrypted nodes from `_decryptedNodeMap` or triggering lazy decryption for the visible window.

## 2. Affected Files

- `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`
- `packages/katlux-toolkit/src/runtime/composables/useDataProvider.ts`
- `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue`
- `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue`
- `packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue`
- `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`
- `packages/katlux-providers/services/DataProvider/ADataProvider.ts`

## 3. Acceptance Criteria

- [x] In `useVirtualDataset.ts`, track `selectAllFilter` so that `isAllSelected` reflects active filter boundaries in dataset selection scope, maintaining the zero-materialization contract (no thousands of rows passed; only `isAllSelected` flag and `unselectedRows` exclusions).
- [x] Expose reactive `dpFields` (derived via `dpStateVersion.value`) from `useDataProvider` / `useVirtualDataset` and use `props.visibleFields || dpFields` in default and modern `KDatatable.vue` as a fallback when `:visibleFields` is not explicitly provided.
- [x] In `CTreeClientDataProvider.allVisibleRows` (and `KTree.vue` virtual scroll mode), return decrypted node data from `_decryptedNodeMap` when available and trigger window decryption (`resolveRangeRows`) for visible virtual tree nodes.
- [x] Add unit tests covering:
  1. `KDatatable` + `KBulkActions` in `virtualScroll: true` mode verifying `isAllSelected` flag and `unselectedRows` contract without materialized rows bloat.
  2. `KDatatable` mounted without `visibleFields` prop where `dataProvider.fields` populates reactively.
  3. `KTree` in `virtualScroll: true` mode bound to an encrypted `CTreeClientDataProvider` with window decryption.

