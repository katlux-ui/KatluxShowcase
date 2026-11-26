# [TASK-169] Emit model update when clearing KDatePicker input in single mode

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:49.697Z
- **Updated**: 2026-11-26

---

## 1. Objective

In single-date mode, clearing the input by typing (deleting all text) does not emit an update event. The input box appears empty, but `v-model` retains the previous date value. (This was previously fixed for range mode, but single mode still has the bug.)

Affected files: `KDatePicker.global.vue:122-124`

---

## 2. Scope & Requirements

`KDatePicker.global.vue:122-124`

---

## 3. Acceptance Criteria

- [ ] Clearing the input text in single-date mode emits update:modelValue (with null/undefined as appropriate) so v-model stays synchronized with the empty input.
