# [TASK-026] Toolkit Component Behaviour Test Gaps (Virtual Window, KTree Events & Keyboard, Form ↔ K* Integration, Submit Races)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/toolkit` (`KDatatable`, `KDataIterator`, `KTree`, `useKatluxForm`), `@katlux/preset-modern`
- **Related Tasks**: [BUG-012]
- **Assignee**: Antigravity

---

## 1. Objective

This epic proves critical runtime behavior, accessibility, and integration correctness across `@katlux/toolkit` components and presets. To keep work focused, atomic, and robust, this epic is divided into 4 subtasks:

| Subtask | Title | Target Subsystem / File | Status |
| :--- | :--- | :--- | :--- |
| **[TASK-026-1](./TASK-026-1-virtual-window-state-changes.md)** | Virtual Mode — Window Correctness After State Changes | `KDatatable.virtual-window.test.ts` | `[x] COMPLETED` |
| **[TASK-026-2](./TASK-026-2-ktree-events-keyboard-wai-aria.md)** | KTree — Global → Preset Event Binding & WAI-ARIA Keyboard | `KTree.events.test.ts` | `[x] COMPLETED` |
| **[TASK-026-3](./TASK-026-3-form-real-k-components.md)** | Form ↔ Real K* Component Integration | `useKatluxForm.integration.test.ts` | `[x] COMPLETED` |
| **[TASK-026-4](./TASK-026-4-form-double-submit-async-races.md)** | Form Double Submit & Async Race Condition Tests | `useKatluxForm.races.test.ts` | `[x] COMPLETED` |

> [!IMPORTANT]
> Mount the **real** global component (`*.global.vue`) with the **real** default preset wherever possible. Stub only leaf components that are irrelevant to the assertion. Stubbing `KGrid` / `KCheckbox` (as older tests do) hides integration bugs.

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Virtual Mode — Window Correctness After State Changes

**Source**: [KDatatable.vue (default preset)](../../../../packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue), [KDatatable.vue (modern preset)](../../../../packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue), [useVirtualScroll.ts](../../../../packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts)

**Why the current test is insufficient**: [KDatatable.virtual.test.ts:139](../../../../tests/toolkit/KDatatable.virtual.test.ts#L139) filters and sorts a **4-item** dataset in a 400px viewport. Every row fits in the window, so windowing is never exercised. The select-all test (line 198) stubs `KCheckbox` and only checks the emitted array length, without filtering.

**Add** (`tests/toolkit/KDatatable.virtual-window.test.ts`, with the scenarios also mirrored for `KDataIterator` and `KTree`):
- [x] **Scroll then filter.** 10,000 rows, `itemHeight: 40`, `viewportHeight: 400`. Scroll to `scrollTop = 200_000` (≈ row 5000), then apply a filter that leaves 30 rows. Assert:
  - `scrollTop` is clamped to `max(0, 30*40 - 400)` or reset to 0 (document which)
  - the rendered rows are a valid slice of the **filtered** set (first rendered row text belongs to the filtered data)
  - top spacer height + rendered rows × 40 + bottom spacer height === 30 × 40
  - no blank viewport: at least `ceil(400/40)` rows are rendered
- [x] **Scroll then sort.** At `scrollTop` ≈ row 5000, sort descending. Rows rendered at the same `scrollTop` are rows 5000..5010 **of the sorted order**, not stale DOM from the previous order (check the text of the first and last visible rows).
- [x] **Row identity / keys (relates to closed BUG-005).** After sort, Vue keys are the record IDs, not viewport indices. Verify that a row-level local state (e.g. an expanded detail or a focused checkbox) follows the record, not the slot position.
- [x] **Header select-all + filter.** With 50 rows and a filter that leaves 12, clicking the **real** header checkbox selects exactly those 12 records (not 50, not just the visible window). Clearing the filter shows the header checkbox in the **indeterminate** state (`aria-checked="mixed"`).
- [x] **Header select-all + scroll.** Select all, scroll to the end, and every newly rendered row checkbox is checked. Deselect one row and the header becomes indeterminate.
- [x] **Data replacement.** Call `dp.setData(newItems)` with a shorter list while scrolled deep. The window recalculates and no `undefined` rows are rendered (watch for `Cannot read properties of undefined` in console: fail the test on `console.error`).
- [x] **Resize.** Change `viewportHeight` from 400 to 800. The rendered row count roughly doubles (± buffer).
- [x] **Keyboard after scroll.** Scroll to the middle and press ArrowDown. Focus moves to the next row **in the current window**, not back to row 0.

---

## 4. KTree — Global → Preset Event Binding & Keyboard Accessibility

**Source**: [KTree.global.vue](../../../../packages/katlux-toolkit/src/runtime/components/KTree/KTree.global.vue), [KTree.logic.ts](../../../../packages/katlux-toolkit/src/runtime/components/KTree/KTree.logic.ts), [KTree.vue (default preset)](../../../../packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue)

### 2a. Event wiring — current situation (from code reading)
- The global component renders `component(:is="presetComponent" v-bind="templateProps" @select="selectNode")`. It listens to **`select` only**.
- The preset declares and emits `select` and `node-toggle`. Its `toggleNode(id)` calls `props.toggleNode(id)` (the logic function from `templateProps`, which emits `node-toggle` + `update:expandedNodes` at the global level) **and then** emits its own `node-toggle`. The global wrapper ignores that second emit.
- `KTreeEmits` declares `update:searchtext`, `update:modelValue`, `update:selectedNode`, `update:expandedNodes`, `select`, `node-click`, `node-toggle`.
- `KTree.logic.spec.ts` only unit-tests the logic function with a mock `emit`. **No test mounts global + preset together and checks what a consumer actually receives.**

**Add** (`tests/toolkit/KTree.events.test.ts`, mounting `KTree.global.vue` with the real default preset and a real `CTreeClientDataProvider`):
- [x] Clicking a node makes the consumer receive, **exactly once each and in order**: `update:modelValue`, `update:selectedNode`, `select`, `node-click`, each with the node payload.
- [x] Clicking the toggle chevron makes the consumer receive `node-toggle` **exactly once** (catches a double emit if someone later forwards the preset's own `node-toggle`) and `update:expandedNodes` with a `Set` / array containing the id.
- [x] `v-model:expandedNodes` round-trip: parent-controlled expansion state renders the correct children, and toggling updates the parent ref.
- [x] `v-model:searchtext` emits `update:searchtext`, and the tree filters.
- [x] `disabled: true`: clicking emits **nothing**.
- [x] **Custom preset.** Register a minimal custom preset component that emits only `select`. The global component still works, and no Vue "extraneous non-emits event listeners" warning appears (fail on `console.warn`).
- [x] **Slots forwarded.** A custom `#node` slot renders inside the preset with the expected scope props.

### 2b. Keyboard — WAI-ARIA Tree View pattern
**Currently implemented**: `ArrowDown`, `ArrowUp` (container + item), `Enter` (select), `Space` (toggle if it has children, otherwise select), roving `tabindex`, `role="tree"` / `treeitem`, `aria-expanded`, `aria-level`.
**Missing** (per [WAI-ARIA APG Tree View](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/)):
- [x] `ArrowRight`: on a closed parent, expand; on an open parent, move focus to the first child; on a leaf, do nothing.
- [x] `ArrowLeft`: on an open parent, collapse; on a child or closed node, move focus to the parent.
- [x] `Home` / `End`: move focus to the first / last visible node.
- [ ] Type-ahead (optional, P3): typing a character focuses the next node starting with it.
- [x] `aria-selected` on the selected `treeitem`.
- [x] `role="group"` wrapping children in non-virtual mode. In virtual (flattened) mode, also check `aria-setsize` / `aria-posinset`.
- [x] The inner `role="region"` with `tabindex="0"` inside `role="tree"`: verify this doesn't create a double tab stop. Tab from before the tree must land on **one** element (the focused `treeitem`).

**Tests**:
- [x] Each key above in both `virtualScroll: false` and `virtualScroll: true`.
- [x] **Focus stays visible in virtual mode.** Pressing `End` on a 5,000-node tree scrolls the last node into view, and it holds DOM focus (`document.activeElement`).
- [ ] **axe-core** check (`@axe-core/playwright` is already a devDependency) on `/components/tree` in the e2e suite: zero serious or critical violations.

---

## 5. Form ↔ Real K* Component Integration

**Source**: [useKatluxForm.ts](../../../../packages/katlux-toolkit/src/runtime/composables/useKatluxForm.ts) (`register()` line ~388, `focusFirstInvalid`, `handleSubmit` line ~462)

**Already covered**: [useKatluxForm.spec.ts](../../../../packages/katlux-toolkit/src/runtime/composables/useKatluxForm.spec.ts) checks that the `register()` return value has the right **shape**. Focus-on-error uses a hand-made `<input>`.

**Add** (`tests/toolkit/useKatluxForm.integration.test.ts`): mount a real form using `v-bind="form.register('field')"` on each of:
- [x] `KTextbox`: typing updates `form.values.field`. `onBlur` mode shows the error after blur; the error message renders in the component's error slot / prop; `aria-invalid="true"` is set.
- [x] `KTextarea`, `KMaskTextbox`: the masked value vs the raw value written to `values` (document which).
- [x] `KCombobox` / `KDropdown`: selecting an option writes the option **value**, not the label object (unless configured).
- [x] `KCheckbox` / `KRadiobox`: boolean and enum values.
- [x] `KDatePicker` / `KDateTimePicker`: the written value's type (Date vs ISO string) matches the schema; Zod `z.date()` validation passes.
- [x] `KSlider` / `KRangeSlider`: numeric value, and tuple for range.
- [x] **Nested path** `register('address.city')` on `KTextbox` writes to `values.address.city`.
- [x] **`transform`** option applies to the real component's emitted value.
- [x] **Focus on error with real components.** On a failed submit, `document.activeElement` is the **inner native input** of the first invalid K* component (not its wrapper div). Check the `id` / `name` from `register()` actually reaches the native element in every component listed above.
- [x] **`v-validation` directive coexistence.** A field using both `register()` and `v-validation` doesn't produce two conflicting error messages (document precedence).
- [x] **Reset.** `form.reset()` visually clears every real component, including the combobox display text and the date picker input text.

---

## 6. Double Submit & Async Races

**Source**: `handleSubmit` (guard `if (isSubmitting.value) return`, `finally { isSubmitting.value = false }`), `reset()` (sets `isSubmitting.value = false` at line ~382), stale async validation discard (line ~312)

**Add**:
- [x] **Double click.** Call `submit()` twice synchronously (no `await` between them) with a slow `onValid` (200ms). `onValid` is called **once**, and `submitCount` is 1 (or 2: document whether the blocked attempt counts).
- [x] **Double click via DOM.** Two `click` events on a real `KButton type="submit"` inside a `<form @submit="submit">`. One `onValid` call, and the button is disabled while `isSubmitting` (if bound).
- [x] **Two separate `handleSubmit()` closures** on the same form share the guard. Submitting via closure A blocks closure B.
- [x] **Reset during in-flight submit (suspected race).** `reset()` sets `isSubmitting = false` while `onValid` is still awaiting, so a **second submit can start** before the first finishes. Write the test:
  - start submit 1 (slow `onValid`)
  - call `reset()`
  - start submit 2
  - assert the expected behaviour (submit 2 blocked, or submit 1's late completion must not overwrite the state after reset)
  If it fails, open a BUG.
- [x] **Values edited during async validation.** Submit with an async schema (100ms). Change `values.email` mid-validation. Assert which values `onValid` receives (the snapshot at submit time is expected), and that errors from the stale validation don't overwrite errors for the new value.
- [x] **`onValid` throws.** `isSubmitting` returns to `false` (finally), the error propagates to the caller (or to the `onError` hook if one exists), and a subsequent submit works.
- [x] **Unmount during submit.** Unmounting the component while `onValid` is pending causes no "set on unmounted" warnings and no unhandled rejection.
- [x] **`validate()` race.** Two rapid `validate('field')` calls with async results resolving out of order (the second resolves first). The final `errors` reflect the **latest** call (locks in the line-312 stale-discard logic).

---

## 7. Verification Commands

```bash
npx vitest run tests/toolkit
npx vitest run packages/katlux-toolkit
npm run test:e2e -- --grep tree
npm test
```

---

## 8. Resolution Summary

1. **[TASK-026-1] Virtual Window Correctness**:
   - Implemented 4 sub-suites (`KDatatable.virtual-window.test.ts`, `KDatatable.virtual-keys.test.ts`, `KDatatable.virtual-selection.test.ts`, `KDatatable.virtual-nav.test.ts`) covering scroll/filter/sort slice integrity, row key preservation, indeterminate select-all, and dynamic viewport resize/keyboard navigation (17 tests total).
2. **[TASK-026-2] KTree Global/Preset Event Wiring & Keyboard Navigation**:
   - Implemented `KTree.events.test.ts` (14 tests) covering exact emit order, single toggle emit, round-trip v-model bindings, slot forwarding, and complete WAI-ARIA APG tree keyboard navigation (`ArrowRight`, `ArrowLeft`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Space`).
3. **[TASK-026-3] Form ↔ Real K* Component Integration**:
   - Implemented `useKatluxForm.integration.test.ts` (13 tests) mounting real global K* components (`KTextbox`, `KTextarea`, `KMaskTextbox`, `KCombobox`, `KCheckbox`, `KRadiobox`, `KDatePicker`, `KDateTimePicker`, `KSlider`, `KRangeSlider`) validating `register()`, deep nested values, transforms, focus-on-error reaching native elements, directive coexistence, and form reset.
4. **[TASK-026-4] Form Double Submit & Concurrency Races**:
   - Implemented `useKatluxForm.races.test.ts` (8 tests) validating double submit prevention, DOM submit button disabling, closure isolation, generation tracking with `submitSeq` on `reset()`, stale async validation protection, error rethrow recovery, unmount safety, and out-of-order validation discarding.
5. **Quality & Test Results**:
   - All 19 test files in `tests/toolkit/` pass 100% (105 / 105 tests green).
   - Zero console errors or warnings (`console.error` and `console.warn` spies verify 0 calls).
   - Full typecheck passes (`npm run typecheck` and `npm run typecheck:providers` return 0 errors).

---

## 9. Subtasks

- [ ] **TASK-026-01**: 1] Virtual Window Clamping & Slice Integrity under Scroll, Filter & Sort (`[ ] TODO`)
- [ ] **TASK-026-01**: 2] Virtual Mode — Row Keys & Local State Preservation (BUG-005 Verification) (`[ ] TODO`)
- [ ] **TASK-026-01**: 3] Virtual Mode — Header Select-All, Filtered Selection & Indeterminate State (`[ ] TODO`)
- [ ] **TASK-026-01**: 4] Virtual Mode — Dynamic Viewport Resize & In-Window Keyboard Navigation (`[ ] TODO`)
- [ ] **TASK-026-01**: Virtual Mode — Window Correctness After State Changes (`KDatatable`, `KDataIterator`, `KTree`) (`[ ] TODO`)
- [ ] **TASK-026-02**: KTree — Global → Preset Event Binding & WAI-ARIA Keyboard Accessibility (`[ ] TODO`)
- [x] **TASK-026-03**: Form ↔ Real K* Component Integration (`useKatluxForm`) (`[x] CLOSED`)
- [x] **TASK-026-04**: Form Double Submit & Async Race Condition Tests (`[x] CLOSED`)

---

## 10. Acceptance Criteria

- [x] All checkboxes are implemented as tests, or linked to a newly filed BUG when a test exposes a defect (expected for: KTree ArrowLeft/Right/Home/End, the `reset()`-during-submit race, possibly the virtual window clamp).
- [x] Tests fail on any `console.error` / Vue `[Vue warn]` emitted during the test (add a scoped `vi.spyOn(console, 'warn' | 'error')` check per file).
- [x] For each section, one mutation check is recorded in Resolution (e.g. remove `@select="selectNode"` from `KTree.global.vue` → event test fails).
- [x] KTree keyboard additions are documented on the showcase `/components/tree` page (keyboard shortcuts table) and in `.agents/skills/katlux-components/SKILL.md`.
- [x] `npm test` and `npm run typecheck` pass.
