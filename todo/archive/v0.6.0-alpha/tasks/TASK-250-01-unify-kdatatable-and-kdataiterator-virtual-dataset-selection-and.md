# [TASK-250-01] Unify KDatatable and KDataIterator virtual dataset, selection, and pagination into headless logic layer

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern`
- **Type**: `Architecture`
- **Parent Task**: `TASK-250`
- **Related Tasks**: TASK-250-02, TASK-250-03, TASK-250-04
- **Assignee**: Unassigned
- **Created At**: 2026-12-14T12:37:35.252Z
- **Updated**: 2026-12-18

---

## 1. Objective

`KDatatable` and `KDataIterator` currently split dataset, selection, and pagination ownership across two competing controllers:

1. In paged mode (`virtualScroll: false`), `useKDatatableLogic` and `useKDataIteratorLogic` instantiate `useDataProvider` and watch `selectAll`, `selectedRows`, `dpCurrentPage`, and `dpPageSize`, while `<KPagination>` inside the preset binds `:dataProvider="props.dataProvider"` to mutate `dp.setCurrentPage()` directly AND emits `@update:currentPage` back up through the preset to the global wrapper.
2. In virtual mode (`virtualScroll: true`), each preset instantiates `useVirtualDataset`, creating a second `useDataProvider` bridge, ignoring `dp.currentPage`, managing windowed range loads, and running its own selection engine (`handleSelectAll`, `toggleRow`) that emits selection updates back up to the logic layer where watchers react again.
3. Because of this split-brain ownership and watcher-driven `emit` pattern, coordination guard flags (`setSelectedRowsFromPreset`, `hasPresetSelectedRowsUpdate`, `lastSyncedSelectAll`, `lastEmittedSelectedRows`, `if (props.virtualScroll) return`) are required to prevent duplicate emissions and clobbered selection state, and every preset must duplicate `useVirtualDataset` boilerplate.

---

## 2. Scope & Requirements

- packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.logic.ts and packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.global.vue — lift useVirtualDataset into useKDatatableLogic as the single source of truth for both paged and virtual modes; expose presentational state and command handlers (displayRows, isLoading, error, isAllSelected, isIndeterminate, isRowSelected, isRowIndeterminate, handleSelectAll, toggleRow, bindContainerRef, onScroll, handleKeyDown, containerCssVars, topSpacerHeight, bottomSpacerHeight, setCurrentPage, setPageSize); remove duplicate useDataProvider bridge, watcher-driven emits, and setSelectedRowsFromPreset / hasPreset* / lastEmitted* guard flags
- packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.logic.ts and packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.global.vue — lift useVirtualDataset (including pitch height itemHeight + gap and grid columns) into useKDataIteratorLogic as the single source of truth; expose command-driven selection, pagination, and virtual scroll state/handlers; remove setSelectedRowsFromPreset and watcher-driven selection overlap
- packages/katlux-toolkit/src/runtime/components/KPagination/KPagination.logic.ts — emit update:currentPage / update:modelValue when urlPageParam updates currentPage in controlled mode (without :dataProvider) so controlled KPagination inside tables/iterators stays synchronized with browser URL navigation
- packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue, packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue, and packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue — convert presets to purely presentational components consuming templateProps state/callbacks and binding KPagination in controlled mode (:currentPage, :pageSize, :totalItems, :urlPageParam) without passing :dataProvider; keep command-mapped @update:* listeners on the global wrappers for 3rd-party custom preset compatibility

---

## 3. Notes

Split into single-concern subtasks: TASK-250-02 (KPagination controlled urlPageParam emission), TASK-250-03 (KDatatable headless unification), and TASK-250-04 (KDataIterator headless unification).

---

## 4. Acceptance Criteria

- [x] useKDatatableLogic and useKDataIteratorLogic own the single useVirtualDataset (and useDataProvider) instance per component for both virtualScroll: false and virtualScroll: true; built-in presets (default and modern) are purely presentational and no longer instantiate useVirtualDataset directly
- [x] Selection (handleSelectAll, toggleRow, filter-change reset) and pagination (setCurrentPage, setPageSize) use command-driven single-emit handlers while prop watchers only sync external props silently; workaround guard flags (setSelectedRowsFromPreset, hasPresetSelectedRowsUpdate, hasPresetUnselectedRowsUpdate, lastSyncedSelectAll, lastEmittedSelectedRows, lastEmittedUnselectedRows) are removed
- [x] Embedded KPagination inside KDatatable and KDataIterator presets binds in controlled mode (:currentPage, :pageSize, :totalItems, :urlPageParam) without mutating dataProvider behind the parent logic layer, KPagination emits update:currentPage on urlPageParam navigation in controlled mode, and standalone KPagination with :dataProvider remains unchanged
- [x] Virtual mode (virtualScroll: true) derives currentPage from the active virtual window and supports seeking via setCurrentPage / :currentPage (scrollToIndex) without mutating dp.currentPage or invalidating virtual window caches
- [x] Custom 3rd-party presets emitting @update:selectedRows, @update:selectAll, or @update:currentPage remain supported via command handlers with single-emit guarantees; unit/integration tests cover unified paged/virtual behavior and npm run ai:check and npm run ai:test pass
