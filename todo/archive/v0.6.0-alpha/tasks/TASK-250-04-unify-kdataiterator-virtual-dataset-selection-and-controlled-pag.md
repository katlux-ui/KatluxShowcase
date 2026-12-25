# [TASK-250-04] Unify KDataIterator virtual dataset, selection, and controlled pagination into headless logic layer

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: @katlux/toolkit
- **Type**: `Architecture`
- **Parent Task**: `TASK-250`
- **Related Tasks**: TASK-250-02, TASK-250-03
- **Assignee**: Unassigned
- **Created At**: 2026-12-18T14:38:06.994Z
- **Updated**: 2026-12-18
- **Closed At**: 2026-12-18T16:50:45.538Z

---

## 1. Objective

KDataIterator duplicates useDataProvider and useVirtualDataset across KDataIterator.logic.ts and default/KDataIterator.vue, relies on watcher-driven selection emits with preset guard flags, and binds KPagination directly to :dataProvider. Lifting useVirtualDataset into useKDataIteratorLogic establishes a single headless source of truth.

---

## 2. Scope & Requirements

- packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.logic.ts, KDataIterator.global.vue, and packages/katlux-toolkit/types.ts — lift useVirtualDataset (with pitch height itemHeight + gap and grid columns) into useKDataIteratorLogic for both paged and virtual modes; expose command-driven selection, pagination, and virtual scroll state/handlers; support virtual currentPage derivation and scrollToIndex seeking; remove guard flags while keeping @update:* listeners for custom 3rd-party presets
- packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue — convert to purely presentational component consuming templateProps and binding KPagination in controlled mode without :dataProvider
- Update affected KDataIterator tests, showcase docs, MCP manifests/scaffold, and skills

---

## 3. Acceptance Criteria

- [x] useKDataIteratorLogic owns the single useVirtualDataset (including pitch height itemHeight + gap and grid columns) for both virtualScroll: false and virtualScroll: true; built-in default KDataIterator preset is purely presentational and no longer instantiates useVirtualDataset directly
- [x] Selection, filter-change reset, and pagination use command-driven single-emit handlers while prop watchers only sync external props silently; setSelectedRowsFromPreset, hasPresetSelectedRowsUpdate, lastSyncedSelectAll, and lastEmittedSelectedRows guard flags are removed
- [x] Embedded KPagination inside default KDataIterator preset binds in controlled mode (:currentPage, :pageSize, :totalItems, :urlPageParam) without passing :dataProvider
- [x] Virtual mode (virtualScroll: true) derives currentPage from the active virtual window and supports seeking via setCurrentPage / :currentPage (scrollToIndex) without mutating dp.currentPage or invalidating virtual window caches
- [x] Custom 3rd-party presets emitting @update:selectedRows, @update:selectAll, or @update:currentPage remain supported via command handlers with single-emit guarantees; unit/integration tests cover unified paged/virtual behavior, docs/MCP/skills are synced, and npm run ai:check and npm run ai:test pass
