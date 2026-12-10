# [TASK-193-24] Eliminate no-explicit-any in @katlux/toolkit form, tab, and overlay runtime components

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/toolkit
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-12, TASK-193-21, TASK-193-23
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:33.615Z

---

## 1. Objective

Resolve the 71 @typescript-eslint/no-explicit-any warnings across 20 files in @katlux/toolkit runtime/components for form, input, layout, tab, and overlay components (KAccordion, KAlert, KCalendar, KCheckbox, KCombobox, KCompositeInput, KContextMenu, KDatePicker, KMultiTabs, KRadiobox, KRangeSlider, KSlider, KTabs, KTextbox, and KToast).

---

## 2. Scope & Requirements

packages/katlux-toolkit/src/runtime/components/{KAccordion,KAlert,KCalendar,KCheckbox,KCombobox,KCompositeInput,KContextMenu,KDatePicker,KMultiTabs,KRadiobox,KRangeSlider,KSlider,KTabs,KTextbox,KToast}/** (20 files) and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [ ] Replace unintended explicit any usages in form and input runtime components (KCalendar, KCheckbox, KCombobox, KCompositeInput, KDatePicker, KRadiobox, KRangeSlider, KSlider, KTextbox)
- [ ] Replace unintended explicit any usages in layout, tab, and overlay runtime components (KAccordion, KAlert, KContextMenu, KMultiTabs, KTabs, KToast)
- [ ] Promote packages/katlux-toolkit/src/runtime/components/** to error in eslint.config.mjs once both runtime/components tasks are complete
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
