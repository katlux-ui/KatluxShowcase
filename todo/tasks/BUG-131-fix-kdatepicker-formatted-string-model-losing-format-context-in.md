# [BUG-131] Fix KDatePicker formatted string model losing format context in calendar highlight and input comparison

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/components/KDatePicker/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:42:24.862Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T22:39:47.487Z

---

## 1. Objective

In `packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.logic.ts:508-511`, when `valueMode` is the default `'date'` and an external `modelValue` / `day` is a formatted string matching `props.format` (e.g. `"25-12-2026"` with `format="DD-MM-YYYY"`), `syncValue` parses it with `parseDateValue(val, props.format)` into a valid `Date` (`d`) but then stores `_date.value = val` (the raw formatted string) instead of `d`.
This causes two bugs:
1. At `KDatePicker.logic.ts:338`, the `maskedModel` watcher calls `parseDateValue(_date.value)` without passing `props.format`, returning `null` for non-ISO formatted strings and breaking equality checks when typing.
2. `<KCalendar :selectedDay="_date">` receives the raw `"DD-MM-YYYY"` string, and `KCalendarMonth.logic.ts:150` calls `parseDateValue(props.selectedDay)` without `format`, returning `null` so the selected day is not highlighted in the calendar popup.

---

## 2. Scope & Requirements

- packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.logic.ts — store parsed `Date` (`d`) in `_date` (or pass `props.format` consistently in L338 and calendar selectedDay projection) so formatted string models highlight in KCalendar and compare accurately
- packages/katlux-toolkit/tests/components/KDatePicker/KDatePicker.logic.spec.ts — add regression tests for non-ISO formatted string models (e.g. `DD-MM-YYYY`) highlighting in KCalendar and comparing cleanly on input

---

## 3. Acceptance Criteria

- [x] Passing a formatted string `modelValue` matching `props.format` (e.g. `"25-12-2026"` with `format="DD-MM-YYYY"`) in default `valueMode="date"` highlights the corresponding day in the KCalendar popup
- [x] Typed-input comparison in `KDatePicker.logic.ts` passes `props.format` (or compares against parsed Date) so equivalent dates do not re-emit spuriously or fail equality checks
- [x] Unit tests cover non-ISO formatted string `modelValue` highlighting in KCalendar and typed-input reconciliation in KDatePicker
- [x] `npm run ai:test` and `npm run ai:check` pass
