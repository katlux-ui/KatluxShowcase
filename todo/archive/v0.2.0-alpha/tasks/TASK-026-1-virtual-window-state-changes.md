# [TASK-026-1] Virtual Mode — Window Correctness After State Changes (`KDatatable`, `KDataIterator`, `KTree`)

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Epic**: `[TASK-026]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-026-toolkit-component-behavior-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/toolkit` (`KDatatable`, `KDataIterator`, `KTree`, `useVirtualScroll`), `@katlux/preset-modern`
- **Assignee**: Antigravity
- **Depends on**: `[BUG-012]`, `[BUG-013]`

---

## Overview
Prove that the virtual windowing calculation in `useVirtualScroll` and consuming components (`KDatatable`, `KDataIterator`, `KTree`) correctly updates DOM rows, spacers, scroll positions, and selection states across state mutations (scrolling, filtering, sorting, dataset replacement, resizing, and keyboard navigation).

To keep execution manageable, atomic, and bounded, this subtask was split into 4 atomic units:

| Subtask | Title | Target Test Suite | Status |
| :--- | :--- | :--- | :--- |
| **[TASK-026-1-1](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/completed-tasks/TASK-026-1-1-scroll-filter-sort-window.md)** | Virtual Window Clamping & Slice Integrity under Scroll, Filter & Sort | `KDatatable.virtual-window.test.ts` | `[x] COMPLETED` |
| **[TASK-026-1-2](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/completed-tasks/TASK-026-1-2-row-keys-local-state.md)** | Virtual Mode — Row Keys & Local State Preservation (BUG-005 Verification) | `KDatatable.virtual-keys.test.ts` | `[x] COMPLETED` |
| **[TASK-026-1-3](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/completed-tasks/TASK-026-1-3-virtual-selection-indeterminate.md)** | Virtual Mode — Header Select-All, Filtered Selection & Indeterminate State | `KDatatable.virtual-selection.test.ts` | `[x] COMPLETED` |
| **[TASK-026-1-4](file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/completed-tasks/TASK-026-1-4-virtual-resize-keyboard-nav.md)** | Virtual Mode — Dynamic Viewport Resize & In-Window Keyboard Navigation | `KDatatable.virtual-nav.test.ts` | `[x] COMPLETED` |

---

## Summary of Subtask Coverage

### 1. [TASK-026-1-1] Scroll, Filter & Sort Window Integrity
- Scroll deep then filter (scrollTop clamped, valid filtered slice, spacer geometry sums to total, no blank viewport).
- Scroll deep then sort (rows rendered at same offset reflect sorted order, not stale DOM).
- Dataset replacement (call `dp.setData(newItems)` with shorter list; window recalculates without `undefined` rows).

### 2. [TASK-026-1-2] Row Identity, Keys & Local State (BUG-005 Verification)
- Verification that rendered `<tr>` keys match record IDs, not viewport indices.
- Verification that row-level local state (expanded detail, inputs) follows the record, not slot position.

### 3. [TASK-026-1-3] Header Select-All, Filtered Selection & Indeterminate State
- Real `KCheckbox` mounted in header and rows (no stubbing).
- Filter active + header select-all selects exactly filtered records; clearing filter transitions to indeterminate (`aria-checked="mixed"`).
- Select-all + scroll retains checked state on newly rendered rows; unchecking one row transitions header to indeterminate.

### 4. [TASK-026-1-4] Viewport Resize & Keyboard Navigation
- Dynamic container resize (changing `viewportHeight` from 400 to 800 doubles visible rows).
- Keyboard navigation after deep scroll (pressing `ArrowDown`/`ArrowUp` keeps focus within visible viewport slice rather than jumping to row 0).

---

## Acceptance Criteria
- [x] All 4 subtasks implemented with concrete, passing tests (zero tautological assertions).
- [x] Documented mutation checks recorded in each subtask resolution.
- [x] Tests fail on unexpected `console.error` or `[Vue warn]`.
- [x] All virtual test suites pass 100% green (17/17 tests across 4 test files).

---

## Resolution
All 4 atomic subtasks have been fully implemented, verified, and archived with comprehensive regression test coverage. All tests run clean without console warnings or errors.
