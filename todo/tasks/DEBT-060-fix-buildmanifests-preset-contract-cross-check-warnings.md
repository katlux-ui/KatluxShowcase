# [DEBT-060] Fix buildManifests preset contract cross-check warnings

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`)
- **Type**: `DEBT`
- **Assignee**: Unassigned
- **Created At**: 2026-11-24T15:04:34.925Z
- **Updated**: 2026-11-24
- **Closed At**: 2026-11-24T15:55:10.806Z

---

## 1. Objective

buildManifests reports 13 [cross-check] warnings where *.global.vue templateProps or event listeners (@update:*) are not declared in the corresponding preset contract:
- KButton: templateProps passes "iconOnly"
- KCombobox: templateProps passes "valueField"
- KCompositeInput: *.global.vue listens to "@update:modelValue"
- KContextMenu: templateProps passes "onContextMenu" and *.global.vue listens to "@update:isOpen"
- KDropdown: *.global.vue listens to "@update:isOpen"
- KGantt: templateProps passes "startingPoint"
- KTextarea: templateProps passes "text" and *.global.vue listens to "@update:text"
- KToast: *.global.vue listens to "@update:modelValue"
- KTreePicker: templateProps passes "modelValue", "valueField", and *.global.vue listens to "@update:modelValue"

---

## 2. Scope & Requirements

Update preset contracts and/or *.global.vue wrappers for KButton, KCombobox, KCompositeInput, KContextMenu, KDropdown, KGantt, KTextarea, KToast, and KTreePicker so all templateProps and @update:* listeners match their preset contracts.

---

## 3. Acceptance Criteria

- [x] All 13 [cross-check] warnings in buildManifests are resolved so preset contracts declare the props and emits passed/listened to by *.global.vue components.
- [x] Running buildManifests produces 0 [cross-check] warnings.
