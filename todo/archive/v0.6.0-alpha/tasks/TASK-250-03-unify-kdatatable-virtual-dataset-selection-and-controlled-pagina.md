# [TASK-250-03] Unify KDatatable virtual dataset, selection, and controlled pagination into headless logic layer

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: @katlux/toolkit, @katlux/preset-modern
- **Type**: `Architecture`
- **Parent Task**: `TASK-250`
- **Related Tasks**: TASK-250-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-18T14:38:06.815Z
- **Updated**: 2026-12-18
- **Closed At**: 2026-12-18T16:28:11.971Z

---

## 1. Objective

KDatatable splits dataset, selection, and pagination ownership between useKDatatableLogic (useDataProvider + watcher-driven emits + guard flags) and each KDatatable.vue preset (a second useVirtualDataset bridge + KPagination bound directly to :dataProvider). Lifting useVirtualDataset into useKDatatableLogic eliminates duplicate bridges, guard flags, and preset boilerplate.

---

## 2. Scope & Requirements

- packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.logic.ts, KDatatable.global.vue, packages/katlux-toolkit/types.ts, and useVirtualDataset.ts (if shared helpers needed) — lift useVirtualDataset into useKDatatableLogic for both paged and virtual modes; expose presentational state and command handlers; derive virtual currentPage and support scrollToIndex seeking without mutating dp.currentPage; remove guard flags and watcher-driven emits while keeping @update:* listeners for custom 3rd-party presets
- packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue and packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue — convert to purely presentational components consuming templateProps and binding KPagination in controlled mode without :dataProvider
- Update affected KDatatable tests, showcase docs, MCP manifests/scaffold, and skills

---

## 3. Acceptance Criteria

- [x] useKDatatableLogic owns the single useVirtualDataset (and useDataProvider) instance for both virtualScroll: false and virtualScroll: true; built-in default and modern KDatatable presets are purely presentational and no longer instantiate useVirtualDataset directly
- [x] Selection (handleSelectAll, toggleRow, filter-change reset) and pagination (setCurrentPage, setPageSize) use command-driven single-emit handlers while prop watchers only sync external props silently; workaround guard flags (setSelectedRowsFromPreset, hasPresetSelectedRowsUpdate, hasPresetUnselectedRowsUpdate, lastSyncedSelectAll, lastEmittedSelectedRows, lastEmittedUnselectedRows) are removed
- [x] Embedded KPagination inside default and modern KDatatable presets binds in controlled mode (:currentPage, :pageSize, :totalItems, :urlPageParam) without passing :dataProvider
- [x] Virtual mode (virtualScroll: true) derives currentPage from the active virtual window and supports seeking via setCurrentPage / :currentPage (scrollToIndex) without mutating dp.currentPage or invalidating virtual window caches
- [x] Custom 3rd-party presets emitting @update:selectedRows, @update:selectAll, or @update:currentPage remain supported via command handlers with single-emit guarantees; unit/integration tests cover unified paged/virtual behavior, docs/MCP/skills are synced, and npm run ai:check and npm run ai:test pass
