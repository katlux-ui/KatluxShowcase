# [TASK-170] Enforce disabled days and min/max bounds in KCalendarMonth logic and keyboard navigation

- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:50.397Z
- **Updated**: 2026-11-26

---

## 1. Objective

Disabled days in `KCalendarMonth` are only visually disabled via CSS. They can still be selected via keyboard navigation and programmatic selection, and `min`/`max` date bounds are not enforced.

Affected files: `presets/.../KCalendarMonth.vue:191-193`, `KCalendarMonth.logic.ts:249-252, 287-294`

---

## 2. Scope & Requirements

`KCalendarMonth.vue:191-193`, `KCalendarMonth.logic.ts:249-252, 287-294`

---

## 3. Acceptance Criteria

- [x] Enforce disabled state and min/max bounds in KCalendarMonth.logic.ts so disabled/out-of-range days cannot be selected via keyboard navigation or programmatic calls.
- [x] Ensure UI attributes (e.g. aria-disabled, disabled) and selection guards match.
