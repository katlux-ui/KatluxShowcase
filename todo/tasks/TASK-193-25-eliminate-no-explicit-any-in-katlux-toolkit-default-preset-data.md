# [TASK-193-25] Eliminate no-explicit-any in @katlux/toolkit default preset data, tree, and gantt components

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/toolkit
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-12, TASK-193-21
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:33.810Z

---

## 1. Objective

Resolve the 75 @typescript-eslint/no-explicit-any warnings across 10 files in @katlux/toolkit default preset components for data, tree, and gantt views (KBulkActions, KDataIterator, KDatatable, KGantt, KPagination, KTree, KTreePicker, and KTreeView).

---

## 2. Scope & Requirements

packages/katlux-toolkit/src/runtime/presets/default/components/{KBulkActions,KDataIterator,KDatatable,KGantt,KPagination,KTree,KTreePicker,KTreeView}/** (10 files)

---

## 3. Acceptance Criteria

- [ ] Replace unintended explicit any usages in default preset KBulkActions, KDataIterator, KDatatable, and KPagination components (4 files, 23 warnings)
- [ ] Replace unintended explicit any usages in default preset KGantt, KTree, KTreePicker, and KTreeView components (6 files, 52 warnings)
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
