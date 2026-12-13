# [BUG-129] Fix duplicate selection and pagination event emissions in KDatatable and KDataIterator

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Parent Task**: `TASK-250` (This task is a subtask of TASK-250.)
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/components/KDatatable/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:42:07.463Z
- **Updated**: 2026-12-13

---

## 1. Objective

Selection and pagination update events are emitted twice in `KDatatable` and `KDataIterator`:
1. In `KDatatable.logic.ts:155-167` and `KDataIterator.logic.ts:98-108`, when `dpFilter` changes while `selectAll.value` is `true`, the watcher mutates `selectAll.value = false`, `selectedRows.value = []`, and `unselectedRows.value = []` (which trigger the reactive watchers at `KDatatable.logic.ts:194-221` and `KDataIterator.logic.ts:113-123` that emit `update:selectAll`, `update:selectedRows`, and `update:unselectedRows`) AND immediately calls `emit?.('update:selectAll', false)`, `emit?.('update:selectedRows', [])`, and `emit?.('update:unselectedRows', [])` directly.
2. When the preset updates both `selectAll` and `selectedRows` on `handleSelectAll()`, the `watch(() => selectAll.value)` watcher in `KDatatable.logic.ts:194-217` and `KDataIterator.logic.ts:113-123` also mutates `selectedRows.value`, firing `watch(() => selectedRows.value)` a second time when `updateSelectedRows` arrives.
3. In `KDatatable.global.vue:92-99`, `updateCurrentPage` and `updatePageSize` call `setCurrentPage(val)` / `setPageSize(val)` (triggering `watch(dpCurrentPage)` and `watch(dpPageSize)` in `KDatatable.logic.ts:140-147`) AND also directly emit `update:currentPage` / `update:pageSize` in non-virtual mode.

---

## 2. Scope & Requirements

- packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.logic.ts — remove redundant direct emits in dpFilter watcher and avoid double-emitting selectedRows when selectAll and selectedRows update together
- packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.global.vue — prevent duplicate update:currentPage and update:pageSize emits when delegating to setCurrentPage/setPageSize in non-virtual mode
- packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.logic.ts — remove redundant direct emits in dpFilter watcher and prevent duplicate update:selectedRows emit on selectAll toggle
- packages/katlux-toolkit/tests/components/KDatatable/ — add regression unit tests verifying single-emit behavior

---

## 3. Acceptance Criteria

- [ ] Changing dpFilter while selectAll is true in KDatatable and KDataIterator emits update:selectAll, update:selectedRows, and update:unselectedRows at most once per transition
- [ ] Toggling selectAll via handleSelectAll in KDatatable and KDataIterator emits update:selectedRows once rather than twice
- [ ] Changing currentPage or pageSize via KPagination in KDatatable (non-virtual mode) emits update:currentPage and update:pageSize once rather than twice
- [ ] Regression unit tests assert exact single-emit counts; npm run ai:test and npm run ai:check pass
