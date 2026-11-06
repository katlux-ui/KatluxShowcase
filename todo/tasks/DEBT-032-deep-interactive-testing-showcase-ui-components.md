# [DEBT-032] Deep Interactive Testing of Showcase UI Components via Component Pages

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (High / Real Component Behavioral Proof)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `apps/showcase/pages/components/`, `tests/pages/components/`
- **Related Files**: `apps/showcase/pages/components/*.vue`, `tests/pages/components/*.test.ts`, `packages/katlux-toolkit/src/runtime/components/**`
- **Assignee**: AI Agent

---

## 1. Description & Philosophical Context

In the Katlux project, the Showcase pages serve a triple purpose:
1. **Interactive Demos**: Live user-facing playgrounds illustrating component usage.
2. **Living Documentation**: Concrete code samples and API specifications.
3. **Integration Test Harness**: A realistic execution context where real `@katlux/toolkit` components are mounted with dynamic `v-model` bindings, prop permutations (`min`, `max`, `step`, `disabled`, `loading`), reactive `.values` display readouts, and user event listeners.

Currently, all 38 test files in [`tests/pages/components/`](file:///home/cagatay/Desktop/projects/KatluxShowcase/tests/pages/components/) contain superficial assertions:
```ts
expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
expect(wrapper.find('h1').text()).toContain('Component')
```
These shallow assertions only prove that the documentation page mounts and has text; they do **not** prove that the components work. If a component's click handler breaks, its `v-model` stops updating, its bounds clamping fails, or its disabled state leaks clicks, these tests still pass.

We must replace these cosmetic checks across all 38 component test suites with **deep interactive tests** executed over the showcase pages, proving that each component actually behaves correctly when interacted with.

---

## 2. Component Categories & Interactive Proof Requirements

### 1. Form Controls & Value Pickers (11 Components)
- **`KSlider` (`slider.test.ts`)**:
  - Test initial values rendered in `.values Value: {{slider1Value}}`.
  - Simulate value update (e.g. emit `@update:value` or drag/input) and assert that `.values` updates reactively (e.g. `Value: 70`).
  - Test custom range bounds (`:min="0" :max="1000" :step="10"`).
  - Verify that the disabled slider displays disabled state and rejects interactions.
- **`KRangeSlider` (`rangeslider.test.ts`)**:
  - Test dual-handle tuple `v-model="tupleRange"` and dual props `v-model:minValue` / `v-model:maxValue`.
  - Update values and verify `.values Range: [...]` updates reactively.
  - Verify disabled range slider behavior.
- **`KCheckbox` (`checkbox.test.ts`) & `KRadiobox` (`radiobox.test.ts`)**:
  - Click checkboxes/radios, verify state changes (`checked` vs `unchecked`, selected radio option), and assert reactive state in template text.
- **`KTextbox` (`textbox.test.ts`) & `KTextarea` (`textarea.test.ts`)**:
  - Enter text via input triggers, assert two-way model binding updates, test clear buttons, and test disabled/readonly attributes.
- **`KMaskTextbox` (`masktextbox.test.ts`)**:
  - Test input formatting against phone, date, or numeric masks, ensuring formatted values update correctly.
- **`KCombobox` (`combobox.test.ts`) & `KDropdown` (`dropdown.test.ts`)**:
  - Open dropdown menu, filter items by typing into search, select an item, and assert that the bound selection model updates.
- **`KCompositeInput` (`composite-input.test.ts`)**:
  - Test multi-part input fields and composite data provider synchronization.

### 2. Navigation, Tabs & Containers (6 Components)
- **`KAccordion` (`accordion.test.ts`)**:
  - Click accordion section headers, assert that collapsed sections expand, and verify that in single-expand mode, previous sections collapse.
- **`KTabs` (`tabs.test.ts`) & `KMultiTabs` (`multitabs.test.ts`)**:
  - Click tab headers, assert active tab changes, and verify the corresponding pane content renders in the DOM.
- **`KPanel` (`panel.test.ts`) & `KGrid` (`grid.test.ts`) & `KLayout` (`layout.test.ts`)**:
  - Verify header, body, and action slot rendering, and verify column/layout structures.

### 3. Overlays, Dialogs & Feedback (6 Components)
- **`KModal` (`modal.test.ts`)**:
  - Click trigger button to open modal, assert dialog container appears in DOM, click close button or backdrop, and assert modal hides and `v-model` returns to `false`.
- **`KContextMenu` (`contextmenu.test.ts`) & `KTooltip` (`tooltip.test.ts`)**:
  - Trigger context menu (right-click) or tooltip (hover/focus), assert visibility, click outside, and assert dismiss.
- **`KToast` (`toast.test.ts`)**:
  - Click button to spawn toast notification, assert toast element is inserted into DOM with specified type and message.
- **`KAlert` (`alert.test.ts`)**:
  - Test alert types (success, info, warning, danger), icon rendering, and dismissible close button action.
- **`KLoader` (`loader.test.ts`)**:
  - Toggle loading state, assert spinner/overlay displays when true and disappears when false.

### 4. Date, Time & Scheduling Pickers (6 Components)
- **`KCalendar` (`calendar.test.ts`)**:
  - Select calendar day, assert selected date highlights and emits selection.
- **`KDatePicker` (`datepicker.test.ts`) & `KDateTimePicker` (`datetimepicker.test.ts`)**:
  - Open popup, pick date/time, assert formatted date updates in the textbox and bound model.
- **`KHourPicker` (`hourpicker.test.ts`) & `KHourSelect` (`hourselect.test.ts`)**:
  - Select hour/minute options and assert bound time updates.
- **`KGantt` (`gantt.test.ts`)**:
  - Verify timeline task rendering, bar positioning, and task selection.

### 5. Data Iteration & Tree Controls (7 Components)
- **`KDatatable` (`datatable.test.ts`)**:
  - Test row rendering, sorting column headers, row selection, and data provider loading.
- **`KDataIterator` (`dataIterator.test.ts`)**:
  - Test custom template item rendering and pagination through dataset pages.
- **`KPagination` (`pagination.test.ts`)**:
  - Click next/previous/page numbers, assert current page changes, and assert event emission.
- **`KBulkActions` (`bulkactions.test.ts`)**:
  - Select items, assert bulk action toolbar appears, trigger bulk action, and assert handler is called.
- **`KTree` (`tree.test.ts`), `KTreeView` (`treeview.test.ts`), `KTreePicker` (`treepicker.test.ts`)**:
  - Expand/collapse tree nodes, select tree leaves, and verify selected node binding.
- **`KIcon` (`icon.test.ts`)**:
  - Test icon name resolution, SVG rendering, and size/color props.

---

## 3. Acceptance Criteria

- [x] **No Shallow Assertions**:
  - Remove all superficial `expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)` and `expect(wrapper.find('h1').text()).toContain(...)` assertions across all 38 files in `tests/pages/components/`.
- [x] **Interactive Proof on Every Component Page**:
  - Each of the 38 component test files must perform real user interactions (triggering clicks, emitting value updates, typing inputs, toggling states) and assert reactive DOM output updates.
- [x] **Real Two-Way Binding Verification**:
  - For form controls and value pickers, assert that updating the component updates the bound showcase `.values` text readouts.
- [x] **State Transition & Boundary Verification**:
  - Assert that disabled states reject interactions, out-of-range values clamp properly, and dialogs/accordions toggle open/closed.
- [x] **CI & Diagnostics**:
  - `npm run ai:check` reports 0 errors.
  - `npm run ai:test -- tests/pages/components` executes all 38 test suites cleanly and passes in under 15 seconds.

