# [TASK-233-03] Add keyboard navigation tests for data display and tree toolkit components

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/toolkit (packages/katlux-toolkit/**)
- **Type**: `Testing`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-03T18:10:33.111Z

---

## 1. Objective

Data display, pagination, and hierarchical tree toolkit components (KDataIterator, KPagination, KTreePicker, KTreeView, KGantt) currently lack unit tests verifying keyboard interactions (Arrow keys, Home/End, PageUp/PageDown, Enter, Space, Escape as applicable).

---

## 2. Scope & Requirements

- tests/toolkit/KDataIterator.unit.test.ts
- tests/toolkit/KPagination.url.test.ts
- tests/toolkit/KTreePicker.virtual.test.ts
- tests/toolkit/KTreeView.unit.test.ts
- tests/toolkit/KGantt.drag-click.test.ts
- packages/katlux-toolkit/tests/components/**

---

## 3. Acceptance Criteria

- [ ] Verify existing keyboard interaction behavior (Arrow keys, Home/End, PageUp/PageDown, Enter, Space, Escape as applicable) for KDataIterator, KPagination, KTreePicker, KTreeView, and KGantt
- [ ] Add keyboard navigation unit tests across the 5 data display and tree component test suites
- [ ] Full npm run ai:test and npm run ai:check pass cleanly
