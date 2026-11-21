# [TASK-109] KDatatable: Name search filter leaves non-matching rows in tbody

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: KDatatable
- **Type**: `Bug`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T15:07:43.910Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T16:13:26.316Z

---

## 1. Objective

In `docs/features/components/data-display.feature` (`Filtering, sorting, and pagination in KDatatable`), typing "Alice" into the name search filter leaves rows that do not contain "Alice" (specifically `tbody tr` at index 4 fails `toContainText("Alice")`). Previously masked because the BDD step only checked `rows.first()`.

---

## 2. Scope & Requirements

Investigate `/components/datatable` showcase and `KDatatable` filter binding to ensure all rendered rows match the active filter.

---

## 3. Acceptance Criteria

- [x] All visible rows in KDatatable match the active name filter ("Alice") in `data-display.feature`.
