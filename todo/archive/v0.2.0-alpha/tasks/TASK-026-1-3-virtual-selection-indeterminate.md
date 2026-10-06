# [TASK-026-1-3] Virtual Mode — Header Select-All, Filtered Selection & Indeterminate State

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Subtask**: `[TASK-026-1]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-026-1-virtual-window-state-changes.md)
- **Parent Epic**: `[TASK-026]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-026-toolkit-component-behavior-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/toolkit` (`KDatatable`, `KCheckbox`), `@katlux/preset-modern`
- **Assignee**: Antigravity
- **Depends on**: `[BUG-012]`, `[TASK-026-1-1]`

---

## Description
Validate header select-all behavior, filtered dataset selection, deep scroll selection persistence, and header indeterminate state (`aria-checked="mixed"` and `.indeterminate`) across both default and modern presets using real `KCheckbox` instances (no stubbing).

## Target Test Files
- `tests/toolkit/KDatatable.virtual-selection.test.ts`

## Test Cases
- [x] **Header select-all + filter**:
  - With 50 rows and a filter leaving 12, clicking the real header checkbox selects exactly those 12 records (not 50, not just the visible window).
  - Clearing the filter shows the header checkbox in indeterminate state (`aria-checked="mixed"` and native `.indeterminate = true`).
- [x] **Header select-all + scroll**:
  - Select all items, scroll to the end of the virtual list, and newly rendered row checkboxes remain checked.
  - Deselecting one row transitions the header to indeterminate state (`aria-checked="mixed"`).
  - Re-checking that row restores header checked state (`aria-checked="true"`).
- [x] **Modern preset parity**:
  - Validated that `KDatatableModern` and `KCheckboxModern` achieve identical behavior for filtering, virtual selection, and indeterminate transitions.

## Acceptance Criteria
- [x] Real `KCheckbox` mounted without component stubbing.
- [x] Concrete, passing tests with no tautological assertions (`expect(true).toBe(true)`).
- [x] Documented mutation check recorded in Resolution.
- [x] Tests fail on unexpected `console.error` or `[Vue warn]`.
- [x] `npx vitest run tests/toolkit/KDatatable.virtual-selection.test.ts` passes 100% green.

---

## Resolution
1. **Component Enhancements & Fixes**:
   - `KCheckbox` (Logic, Global, Default, Modern): Added `indeterminate?: boolean` prop and template forwarding. Updated `:aria-checked="props.indeterminate ? 'mixed' : isChecked"`, `:indeterminate.prop="props.indeterminate"`, and attached an `inputRef` watcher to directly synchronize the DOM `.indeterminate` property in all environments.
   - `KDatatable` (Default & Modern): Bound the header checkbox to `:model-value="isAllSelected" :indeterminate="isIndeterminate" @update:model-value="handleSelectAll"`. Implemented selection synchronization against the full active dataset (`datatableItems.value`), ensuring deselecting a row in virtual scroll mode filters against all active rows rather than merely the visible viewport slice.
2. **Behavioral Test Suite (`tests/toolkit/KDatatable.virtual-selection.test.ts`)**:
   - Built a comprehensive test harness mounting real `KCheckbox` components without stubbing.
   - Tested filtered selection (50 items total, 12 filtered). Clicking header select-all selected only the 12 matching items. Clearing the filter transitioned the header checkbox to indeterminate state (`aria-checked="mixed"`, `indeterminate: true`).
   - Tested 100-item full selection and scrolled to the end of the virtual list. Confirmed that newly rendered rows in the bottom window remained checked. Deselecting a row updated the selection to 99 and transitioned the header to indeterminate. Re-checking the row restored checked state (`aria-checked="true"`, `indeterminate: false`).
   - Confirmed full parity in modern preset (`KDatatableModern` + `KCheckboxModern`).
3. **Mutation Verification**:
   - Mutating `isIndeterminate` in Default preset `KDatatable` to return `false` caused:
     - `AssertionError: expected 'false' to be 'mixed'` at line 129
     - `AssertionError: expected 'false' to be 'mixed'` at line 214
   - Mutating `isIndeterminate` in Modern preset `KDatatable` to return `false` caused:
     - `AssertionError: expected 'false' to be 'mixed'` at line 297
   - Reverting all mutations restored tests to 100% green (3/3 passing, 0 console errors or Vue warnings).
