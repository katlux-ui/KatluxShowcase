# [TASK-168] Fix KDatePicker timezone/SSR day-shifting and add date-only value mode

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:48.958Z
- **Updated**: 2026-11-28

---

## 1. Objective

The date model in `KDatePicker` represents dates as a `Date` object at local midnight. This causes values to shift days across different timezones and between SSR and CSR. There is currently no "date-only" value mode (e.g., `YYYY-MM-DD` string or timezone-independent representation). While the November 10 parsing bug was fixed by anchoring the regex pattern, the underlying timezone/Date root cause remains.

Affected files: `KDatePicker.logic.ts:118, 137, 248`

---

## 2. Scope & Requirements

`KDatePicker.logic.ts:118, 137, 248`

---

## 3. Acceptance Criteria

- [x] Introduce or support a timezone-safe date-only value mode (or normalize internal/external date handling) so dates do not shift days across timezones or SSR/CSR boundaries.
