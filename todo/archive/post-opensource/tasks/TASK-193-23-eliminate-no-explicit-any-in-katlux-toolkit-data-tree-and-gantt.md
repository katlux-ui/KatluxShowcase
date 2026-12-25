# [TASK-193-23] Eliminate no-explicit-any in @katlux/toolkit data, tree, and gantt runtime components

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/toolkit
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-12, TASK-193-21
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:23.925Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T14:47:38.591Z

---

## 1. Objective

Resolve the 129 @typescript-eslint/no-explicit-any warnings across 14 files in @katlux/toolkit runtime/components for data, tree, and gantt components (KBulkActions, KDatatable, KPagination, KGantt, KTree, KTreePicker, and KTreeView).

---

## 2. Scope & Requirements

packages/katlux-toolkit/src/runtime/components/{KBulkActions,KDatatable,KPagination,KGantt,KTree,KTreePicker,KTreeView}/** (14 files)

---

## 3. Acceptance Criteria

- [x] Replace unintended explicit any usages in KDatatable, KBulkActions, and KPagination runtime component files (7 files, 50 warnings)
- [x] Replace unintended explicit any usages in KGantt, KTree, KTreePicker, and KTreeView runtime component files (7 files, 79 warnings)
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
