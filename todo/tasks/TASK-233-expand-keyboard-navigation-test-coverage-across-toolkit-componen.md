# [TASK-233] Expand keyboard navigation test coverage across toolkit components

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/toolkit (packages/katlux-toolkit/**)
- **Type**: `Testing`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-03T07:29:21.814Z

---

## 1. Objective

Keyboard navigation tests exist in only 7 of 32 toolkit component test suites, leaving interactive components without verified WAI-ARIA keyboard interaction coverage.

---

## 2. Scope & Requirements

packages/katlux-toolkit/tests/**, tests/toolkit/**

---

## 3. Notes

Split out from TASK-189 so each concern is tracked and verified independently.

---

## 4. Acceptance Criteria

- [ ] Audit all 32 toolkit components to identify interactive components lacking keyboard navigation unit tests
- [ ] Add keyboard navigation tests (Enter, Space, Escape, Arrow keys, Home/End as applicable) across interactive component test suites beyond the initial 7
- [ ] Full npm run ai:test and npm run ai:check pass cleanly
