# [TASK-004] KDatePicker Range Selection Mode

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` / `KDatePicker`, `KCalendar`
- **Assignee**: Closed
- **Completed**: 2026-11-10

---

## Description
Allow users to select a start date and an end date with visual span highlighting between the two selected dates.

---

## Acceptance Criteria
- [x] Add `range: boolean` prop to `KDatePicker`.
- [x] Emits array of two dates `[startDate, endDate]`.
- [x] Highlight range track in calendar popup with CSS tokens `--calendar-range-bg`.
- [x] Quick-select presets: "Today", "Yesterday", "Last 7 Days", "Last 30 Days", "This Month".

---

## Technical Notes
- Must adhere strictly to CSS design tokens for highlight tracks.
- Ensure keyboard navigation supports date span selection.

---

## Verification
- Showcase page: `/components/datepicker`
- Unit tests: `packages/katlux-toolkit/tests/components/KDatePicker/`
