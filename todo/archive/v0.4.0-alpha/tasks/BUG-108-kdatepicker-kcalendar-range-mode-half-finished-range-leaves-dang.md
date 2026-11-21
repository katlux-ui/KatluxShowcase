# [BUG-108] KDatePicker & KCalendar Range Mode: Half-Finished Range Leaves Dangling Start & Emits Premature [Date, null]

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/components/KDatePicker/**`, `packages/katlux-toolkit/src/runtime/components/KCalendar/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

1. **Half-finished range selection in `KDatePicker` leaves a dangling start date (`KDatePicker.logic.ts:180-247`)**:
   - When `props.range` is `true` and the user clicks the first date in the popup calendar, `dateSelected` sets `_date.value = [date, null]` and `maskedModel.value = "${formatDate(date)} - "`.
   - If the user closes the dropdown (`calendarShow.value = false`) or blurs the input without picking a second date, `_date.value` remains stuck at `[date, null]` (a dangling start date) and `maskedModel.value` remains `"DD.MM.YYYY - "`, desynchronized from `props.modelValue` / `props.day`. On the next click, `dateSelected` treats the abandoned start date as still active.
   - Similarly, if the user partially edits the text box to a single date or trailing separator (`"10.03.2026 - "`) and blurs/closes, the half-finished input is never reconciled with `_date` or `modelValue`.
2. **`KCalendar` prematurely emits `[date, null]` to `update:modelValue` and `update:selectedDay` on the first click of a range (`KCalendar.logic.ts:121-130, 227-249`)**:
   - `watch(() => monthSelectedDay.value, ..., { flush: 'sync' })` at `KCalendar.logic.ts:121-130` fires immediately when `dayClicked` assigns `monthSelectedDay.value = [date, null]` on the first click of a range, leaking a half-selected `[Date, null]` tuple to parent `v-model` listeners before the range is completed.

---

## 2. Scope & Requirements

- Reconcile incomplete range state (`[start, null]` or partial `maskedModel`) in `KDatePicker.logic.ts` / `KDatePicker.global.vue` when `calendarShow` closes or the input blurs.
- Guard `watch(() => monthSelectedDay.value)` in `KCalendar.logic.ts` so intermediate `[date, null]` range states are not emitted to `update:modelValue` or `update:selectedDay`.
- Add unit tests covering abandoned half-range selection via calendar click and partial text input in `KDatePicker` and `KCalendar`.

---

## 3. Acceptance Criteria

- [x] In KDatePicker.logic.ts, when calendarShow transitions from true to false (or on blur) while props.range is true and _date.value is an incomplete range ([start, null]) or maskedModel contains a half-typed range, reconcile _date.value and maskedModel.value back to the committed modelValue/day prop (or empty [] / '' if no committed range exists) so no dangling start date remains.
- [x] In KDatePicker.logic.ts watch(maskedModel), if the user edits a committed range in the text input into an incomplete/invalid partial string and blurs or closes the picker, reconcile or clear the state consistently with v-model.
- [x] In KCalendar.logic.ts (L121-130 and dayClicked at L227-249), do not emit update:modelValue or update:selectedDay with a half-finished [date, null] array on the first click of a range selection; only emit update:modelValue and update:selectedDay once both [start, end] dates of the range are selected (or when cleared).
- [x] Add dual-case unit tests in KDatePicker.range.spec.ts and KCalendar.logic.spec.ts verifying: (a) completing a 2-click range emits [start, end], and (b) clicking only 1 date and closing the dropdown / blurring does not emit [date, null] and does not leave a dangling start date on subsequent opens.
