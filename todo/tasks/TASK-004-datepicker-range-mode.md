# [TASK-004] KDatePicker Range Selection Mode

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` / `KDatePicker`, `KCalendar`
- **Assignee**: Unassigned

---

## Description
Allow users to select a start date and an end date with visual span highlighting between the two selected dates.

---

## Acceptance Criteria
- [ ] Add `range: boolean` prop to `KDatePicker`.
- [ ] Emits array of two dates `[startDate, endDate]`.
- [ ] Highlight range track in calendar popup with CSS tokens `--calendar-range-bg`.
- [ ] Quick-select presets: "Today", "Yesterday", "Last 7 Days", "Last 30 Days", "This Month".

---

## Technical Notes
- Must adhere strictly to CSS design tokens for highlight tracks.
- Ensure keyboard navigation supports date span selection.

---

## Verification
- Showcase page: `/components/datepicker`
- Unit tests: `packages/katlux-toolkit/tests/components/KDatePicker/`
