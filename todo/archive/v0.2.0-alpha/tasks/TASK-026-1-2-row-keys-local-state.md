# [TASK-026-1-2] Virtual Mode — Row Keys & Local State Preservation (BUG-005 Verification)

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Subtask**: `[TASK-026-1]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-026-1-virtual-window-state-changes.md)
- **Parent Epic**: `[TASK-026]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-026-toolkit-component-behavior-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/toolkit` (`KDatatable`), `@katlux/preset-modern`
- **Assignee**: Antigravity
- **Depends on**: `[BUG-005]`, `[TASK-026-1-1]`

---

## Description
Validate that row keys in virtual mode use record IDs rather than viewport indices (verifying regression prevention for `BUG-005`), and ensure that row-level local state (such as focused input, expanded detail, or inner component state) follows the record, not the DOM slot position.

## Target Test Files
- `tests/toolkit/KDatatable.virtual-keys.test.ts`

## Test Cases
- [x] **Row identity / keys (BUG-005 verification)**:
  - Verify rendered `<tr>` keys match record IDs (`id`, `_id`, or `idKey`), rather than `index` or `startIndex + index`.
  - After sorting or filtering, verify Vue keys correspond to the record IDs of the new slice.
- [x] **Row-level local state preservation**:
  - Render an interactive element or local stateful component inside a custom cell slot (e.g. an expanded detail toggle or focused input).
  - Mutate sort order or scroll position.
  - Assert that the local state follows the record and does not inadvertently attach to an unrelated record occupying the same slot index.

## Acceptance Criteria
- [x] Concrete, passing tests with no tautological assertions (`expect(true).toBe(true)`).
- [x] Documented mutation check recorded in Resolution.
- [x] Tests fail on unexpected `console.error` or `[Vue warn]`.
- [x] `npx vitest run tests/toolkit/KDatatable.virtual-keys.test.ts` passes 100% green.

---

## Resolution
1. **Modern Preset Fallback Key Parity**:
   - In `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue`, updated `getRowKey` fallback to use `props.virtualScroll ? startIndex.value + index : index` instead of `index`, aligning it with default preset and resolving the missing modern parity noted in `BUG-005`.
2. **Key Evaluation & Verification**:
   - Built a comprehensive test suite `tests/toolkit/KDatatable.virtual-keys.test.ts` testing:
     - Real Vue VNode keys derived from record IDs (`id`, `_id`, or custom `idKey`).
     - Key updating across sort order mutations.
     - Fallback global virtual indexing (`startIndex + index`) when records have no ID, preventing DOM node recycling of index 0..10.
     - Row-level local state persistence using an interactive stateful component (`StatefulCell`). Confirmed that after sorting, internal reactive state (expanded detail) follows the mutated record to its new DOM position rather than lingering on the slot index.
     - Parity across `KDatatableDefault`, `KDatatableModern`, and `KDatatableGlobal`.
3. **Mutation Check**:
   - Mutating `getRowKey` in `KDatatable.vue` to return `index` (simulating the `BUG-005` regression) caused 5 out of 6 tests to immediately fail:
     - `AssertionError: expected [ 0, 1, 2, 3 ] to deeply equal [ 101, 102, 103, 104 ]`
     - `AssertionError: expected 0 to be 48`
     - `AssertionError: expected true to be false` (local state stayed stuck to slot index 1 instead of moving to slot index 2 with Bob).
   - Reverting the mutation restored all tests to 100% green.
