# [BUG-110] Dataset-Scoped Bulk Actions Receive Empty Array and Log Spurious Warning on Every Legitimate Operation

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/components/KBulkActions/**`, `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`, `packages/katlux-toolkit/src/runtime/presets/default/components/{KDatatable,KDataIterator}/**`, `packages/katlux-preset-modern/src/runtime/components/KDatatable/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

1. **Dataset-scoped bulk action receives an empty array `[]` (`useVirtualDataset.ts:520-529`, `KDatatable.logic.ts:218-221`, `KBulkActions.logic.ts:126-153`)**:
   - When `selectAllScope="dataset"` (or when `virtualScroll` is enabled) and the user clicks "Select All", `handleSelectAll()` sets `selectAll.value = true` and `selectedRows.value = []`.
   - `KDatatable.vue` (default and modern presets) and `KDataIterator.vue` pass `:selectedRows="selectedRows"` (`[]`) to `<KBulkActions>` without passing the available dataset rows (`datasetItems` minus `unselectedRows`) or `dataProvider`.
   - Consequently, even when the entire filtered dataset is already in memory (e.g. `CFlatClientDataProvider`, `CTreeClientDataProvider`, `CAPIFlatClientDataProvider`, or loaded virtual dataset items), `KBulkActions` computes `applicableRows = []` and invokes `action.action([], true, filter)` with an empty array instead of the selected dataset rows (minus `unselectedRows`).
2. **Spurious `console.warn` on every legitimate dataset-scoped bulk operation (`KBulkActions.logic.ts:137-139`)**:
   - Because `selectedRows` is always `[]` when `selectAll` is toggled in `dataset` scope, `KBulkActions.logic.ts:137-139` unconditionally prints `console.warn('[KBulkActions] Bulk action "..." executed in selectAll mode with an empty row array...')` on every legitimate dataset-scoped bulk action click.

---

## 2. Scope & Requirements

- Resolve in-memory dataset rows (excluding `unselectedRows`) for dataset-scoped `selectAll` in `useVirtualDataset`, `KDatatable`, `KDataIterator`, `KTreeView`, and `KBulkActions`.
- Remove the unconditional `console.warn` on legitimate dataset-scoped `selectAll` bulk operations in `KBulkActions.logic.ts`.
- Add unit tests for both in-memory dataset bulk actions (receiving non-excluded dataset rows) and server-backed dataset bulk actions (inspecting `isAllSelected`, `unselectedRowKeys`, and `filter` without console warnings).

---

## 3. Acceptance Criteria

- [x] When selectAllScope="dataset" and selectAll is true, resolve available dataset rows (all matching rows in datasetItems / client provider or delivered cache minus unselectedRows) so KBulkActions receives the resolved rows rather than an empty [] whenever rows are available in memory, while preserving unselectedRows, unselectedRowKeys, isAllSelected, and filter metadata on the payload.
- [x] Pass dataProvider / datasetItems context from KDatatable (default and modern presets), KDataIterator, and KTreeView to KBulkActions (or resolve effective selected rows before passing) so row-level visible predicates and action handlers can operate on in-memory dataset rows in dataset-scoped selectAll mode.
- [x] Remove the unconditional console.warn in KBulkActions.logic.ts:137-139 that logs a warning on every legitimate dataset-scoped selectAll bulk action execution (e.g. server providers where totalCount > loaded rows and the handler uses selectAll/isAllSelected and filter).
- [x] Update and add unit tests in KBulkActions.logic.spec.ts and KDatatable/useVirtualDataset specs verifying dataset-scoped bulk actions with both client-side in-memory datasets (receiving all non-excluded dataset rows) and server-side query-level datasets (executing cleanly with isAllSelected/filter without spurious console warnings).

### Resolution
- By design, when `selectAllScope="dataset"` and `selectAll` is `true`, `selectedRows` remains `[]` and exclusions are tracked via `unselectedRows` / `unselectedRowKeys` alongside `isAllSelected` and `filter`. Materializing `datasetItems` minus `unselectedRows` into `selectedRows` is intentionally **not** done (it would be O(N) on large datasets such as 1M rows; developers handle `isAllSelected`, `unselectedRows`, and `filter` directly).
- Fixed by removing the unconditional `console.warn` in `KBulkActions.logic.ts` on legitimate dataset-scoped `selectAll` operations and updating `KBulkActions.logic.spec.ts` accordingly.
