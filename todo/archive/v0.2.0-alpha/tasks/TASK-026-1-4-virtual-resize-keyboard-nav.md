# [TASK-026-1-4] Virtual Mode — Dynamic Viewport Resize & In-Window Keyboard Navigation

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Subtask**: `[TASK-026-1]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/completed-tasks/TASK-026-1-virtual-window-state-changes.md)
- **Parent Epic**: `[TASK-026]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-026-toolkit-component-behavior-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/toolkit` (`KDatatable`, `useVirtualScroll`), `@katlux/preset-modern`
- **Assignee**: Antigravity
- **Depends on**: `[BUG-012]`, `[TASK-026-1-1]`

---

## Description
Validate dynamic reactivity to container viewport dimension changes and keyboard accessibility navigation (`ArrowDown`, `ArrowUp`, `PageDown`, `PageUp`) in virtual scrolling mode, ensuring focus stays within the currently visible viewport slice rather than jumping back to row 0.

## Target Test Files
- `tests/toolkit/KDatatable.virtual-nav.test.ts`

## Test Cases
- [x] **Dynamic viewport resize**:
  - Render virtual datatable with `viewportHeight: 400`.
  - Dynamically update `viewportHeight` to `800`.
  - Assert that rendered row count roughly doubles (± buffer) to cover the enlarged viewport without rendering artifacts.
- [x] **Keyboard navigation after deep scroll**:
  - Scroll container to the middle (e.g. index 5,000 in a 10,000 row list).
  - Press `ArrowDown` / `ArrowUp`.
  - Assert that focused row moves to the next/previous row within the active viewport window, rather than jumping to row 0 or snapping out of the viewport.

## Acceptance Criteria
- [x] Concrete, passing tests with no tautological assertions (`expect(true).toBe(true)`).
- [x] Documented mutation check recorded in Resolution.
- [x] Tests fail on unexpected `console.error` or `[Vue warn]`.
- [x] `npx vitest run tests/toolkit/KDatatable.virtual-nav.test.ts` passes 100% green.

---

## Resolution

1. **In-Window Focus Correction (`KDatatable.vue` in Default & Modern Presets)**:
   - Synchronized `scrollTop` from `useVirtualScroll` into both presets' `handleKeyDown` logic.
   - When `ArrowDown`, `ArrowUp`, `PageDown`, or `PageUp` is pressed after scrolling, the table calculates the in-view window slice `[firstInView, lastInView]`.
   - If focus is not currently within the visible viewport (e.g. initial `-1` or far out of view), `ArrowDown` anchors focus to `firstInView` rather than resetting to row 0.
   - Added `ensureVisible` helper to smoothly reveal rows at the edges while preventing snap jumps when the newly focused row is already visible within the viewport.
   - Updated `scrollToIndex` in `useVirtualScroll.ts` to directly sync `containerRef.scrollTop` for test and browser runtime environments.

2. **Dynamic Viewport Resize Reactivity**:
   - Verified that updating `:viewportHeight` prop from 400 to 800 dynamically updates `viewportHeight` in `useVirtualScroll`, doubling in-view row capacity (10 -> 20 rows in default preset; 8 -> 16 in modern preset) without layout or DOM rendering artifacts.

3. **Mutation Check & Failure Proof**:
   - Reverting `handleKeyDown` to `focusedIndex.value = Math.min(total - 1, focusedIndex.value + 1)` with `scrollToIndex` unconditionally resets row to 0 on initial ArrowDown when scrolled to 5,000 (`User 00001` instead of `User 05001`), immediately breaking the test assertions.

4. **Test Suite Results**:
   - `npx vitest run tests/toolkit/KDatatable.virtual-nav.test.ts` passes 4/4 tests 100% green.
   - Full virtual test suites (`KDatatable.virtual-*.test.ts`) pass 17/17 tests 100% green.
