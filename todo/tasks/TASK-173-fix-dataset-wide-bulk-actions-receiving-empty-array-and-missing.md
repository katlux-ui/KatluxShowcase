# [TASK-173] Fix dataset-wide bulk actions receiving empty array and missing idKey in KBulkActions

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:52.796Z
- **Updated**: 2026-11-26

---

## 1. Objective

Dataset-wide bulk actions still receive an empty array, and `idKey` is never passed through. This issue has remained open across three evaluation rounds.

Affected files: `KBulkActions.logic.ts:38-58, 112-146`, `KBulkActions.global.vue:8-16`

---

## 2. Scope & Requirements

`KBulkActions.logic.ts:38-58, 112-146`, `KBulkActions.global.vue:8-16`

---

## 3. Acceptance Criteria

- [ ] Pass idKey properly from KBulkActions.global.vue to KBulkActions.logic.ts.
- [ ] Ensure dataset-wide bulk actions receive the expected selected/dataset items or IDs instead of an empty array.
