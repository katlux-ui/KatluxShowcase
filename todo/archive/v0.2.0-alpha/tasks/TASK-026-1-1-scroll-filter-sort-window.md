# [TASK-026-1-1] Virtual Window Clamping & Slice Integrity under Scroll, Filter & Sort

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Subtask**: `[TASK-026-1]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-026-1-virtual-window-state-changes.md)
- **Parent Epic**: `[TASK-026]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-026-toolkit-component-behavior-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/toolkit` (`KDatatable`, `useVirtualScroll`), `@katlux/preset-modern`
- **Assignee**: Antigravity
- **Depends on**: `[BUG-012]`, `[BUG-013]`

---

## Description
Validate that virtual scrolling calculations in `useVirtualScroll` and `KDatatable` remain strictly accurate when deep scroll positions are followed by mutations such as filtering, sorting, or dataset replacement.

## Target Test Files
- `tests/toolkit/KDatatable.virtual-window.test.ts`

## Test Cases
- [x] **Scroll then filter**: 10,000 rows, `itemHeight: 40`, `viewportHeight: 400`. Scroll to `scrollTop = 200_000` (≈ row 5000), then apply a filter that leaves 30 rows:
  - `scrollTop` is clamped to `max(0, 30*40 - 400)` (documented and asserted).
  - Rendered rows are a valid slice of the **filtered** set (first rendered row text belongs to the filtered data).
  - Spacer heights obey geometry: `topSpacerHeight + renderedRowsCount * 40 + bottomSpacerHeight === 30 * 40`.
  - No blank viewport: at least `ceil(400/40)` rows are rendered.
- [x] **Scroll then sort**: At `scrollTop` ≈ row 5000, sort descending. Rows rendered at the same `scrollTop` are rows 5000..5010 **of the sorted order**, not stale DOM from the previous order (assert text of the first and last visible rows).
- [x] **Data replacement**: Call `dp.setData(newItems)` with a shorter list while scrolled deep. The window recalculates and no `undefined` rows are rendered (watch for `Cannot read properties of undefined` in console; fail test on `console.error`).

## Acceptance Criteria
- [x] Concrete, passing tests with no tautological assertions (`expect(true).toBe(true)`).
- [x] Documented mutation check recorded in Resolution.
- [x] Tests fail on unexpected `console.error` or `[Vue warn]`.
- [x] `npx vitest run tests/toolkit/KDatatable.virtual-window.test.ts` passes 100% green.

---

## Resolution
1. **Clamping Reactivity in `useVirtualScroll.ts`**:
   - Updated `watch([totalHeight, viewportHeight])` to dynamically clamp `scrollTop` to `maxScroll = Math.max(0, newTotal - newVp)` whenever dataset height or viewport height shrinks.
   - Updated `containerRef.value.scrollTop` to synchronize DOM container scroll position with the clamped reactive ref.
2. **Data Provider Reactivity in `useDataProvider.ts`**:
   - Preserved `rowMap` even when empty (`length === 0`) so filtered empty sets or mutations are not erroneously bypassed by unfiltered fallback `allData`.
3. **Reactive Options in `KDatatable.vue` (Default & Modern Presets)**:
   - Wrapped `itemHeight`, `containerHeight`, and `buffer` in `computed` refs before passing them into `useVirtualScroll`, ensuring that dynamic prop mutations (like viewport resizing) trigger recalculation.
   - Prioritized reactive `virtualRows.value` in `datatableItems`.
4. **Test Suite Verification**:
   - Created `tests/toolkit/KDatatable.virtual-window.test.ts` covering deep scroll + filter clamping, deep scroll + sorting DOM replacement, dataset replacement without `undefined` rows, and global component wrapper parity (`KDatatableGlobal`).
   - 4/4 tests pass in `tests/toolkit/KDatatable.virtual-window.test.ts`.
5. **Mutation Check**:
   - Bypassing the clamp logic in `useVirtualScroll.ts` resulted in immediate failure of 3 tests:
     `AssertionError: expected 200000 to be 800` (scroll+filter and global tests) and `expected 200000 to be 1600` (data replacement test).
   - Re-enabling the clamping restored 100% green test passes.
