# [TASK-173] Fix dataset-wide bulk actions receiving empty array and missing idKey in KBulkActions

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:52.796Z
- **Updated**: 2026-11-28

---

## 1. Objective

Dataset-wide bulk actions still receive an empty array, and `idKey` is never passed through. This issue has remained open across three evaluation rounds.

Affected files: `KBulkActions.logic.ts:38-58, 112-146`, `KBulkActions.global.vue:8-16`

---

## 2. Scope & Requirements

`KBulkActions.logic.ts:38-58, 112-146`, `KBulkActions.global.vue:8-16`

---

## 3. Acceptance Criteria

- [x] Pass idKey properly from KBulkActions.global.vue to KBulkActions.logic.ts.
- [x] Ensure dataset-wide bulk actions receive the expected selected/dataset items or IDs instead of an empty array.

### Resolution
- Added `idKey` (default `'id'`) and `datasetRows` props to `KBulkActions.global.vue` and `KBulkActionsProps` so `idKey` and in-memory dataset rows flow cleanly to `useKBulkActionsLogic`.
- Updated `KBulkActions.logic.ts` (`resolveEffectiveSelectedRows`, `visibleBulkActions`, `doAction`) to resolve non-excluded items and `selectedRowKeys` (via `idKey`) from `datasetRows` when `selectAll` is true with empty `selectedRows`, and evaluate per-row/bulk `visible` predicates against the resolved rows while preserving `[]` + `isAllSelected`/`unselectedRows`/`unselectedRowKeys`/`filter` for unloaded server-side datasets.
- Added `resolveInMemoryDatasetRows` / `inMemoryDatasetRows` in `useVirtualDataset` and forwarded `:idKey="rowIdKey"` and `:datasetRows="inMemoryDatasetRows"` from `KDatatable` (default and modern presets) and `KDataIterator` (default preset).
- Synchronized `apps/showcase/pages/components/bulkactions.vue`, `.agents/skills/katlux-components/components/{KBulkActions,KDatatable}.md`, and rebuilt MCP manifests (`@katlux/mcp-helper`).
