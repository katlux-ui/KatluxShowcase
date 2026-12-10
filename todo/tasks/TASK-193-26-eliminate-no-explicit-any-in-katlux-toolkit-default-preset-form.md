# [TASK-193-26] Eliminate no-explicit-any in @katlux/toolkit default preset form and feedback components

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/toolkit
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-12, TASK-193-21, TASK-193-25
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:34.019Z

---

## 1. Objective

Resolve the 42 @typescript-eslint/no-explicit-any warnings across 14 files in @katlux/toolkit default preset form, navigation, and feedback components (KButton, KCalendar, KCheckbox, KCombobox, KCompositeInput, KContextMenu, KDatePicker, KDateTimePicker, KLoader, KMultiTabs, KTabs, and KToastContainer).

---

## 2. Scope & Requirements

packages/katlux-toolkit/src/runtime/presets/default/components/{KButton,KCalendar,KCheckbox,KCombobox,KCompositeInput,KContextMenu,KDatePicker,KDateTimePicker,KLoader,KMultiTabs,KTabs,KToastContainer}/** (14 files) and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [ ] Replace unintended explicit any usages in default preset form/input components (KButton, KCalendar, KCheckbox, KCombobox, KCompositeInput, KDatePicker, KDateTimePicker)
- [ ] Replace unintended explicit any usages in default preset navigation/feedback components (KContextMenu, KLoader, KMultiTabs, KTabs, KToastContainer)
- [ ] Promote packages/katlux-toolkit/src/runtime/presets/default/** to error in eslint.config.mjs once both default-preset tasks are complete
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
