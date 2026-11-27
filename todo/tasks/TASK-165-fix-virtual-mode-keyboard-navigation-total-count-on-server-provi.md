# [TASK-165] Fix virtual mode keyboard navigation total count on server providers

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:46.515Z
- **Updated**: 2026-11-27

---

## 1. Objective

In virtual mode with server-side providers, keyboard navigation uses the length of the currently loaded page instead of `rowCount` as the total row count. As a result, arrow-key navigation stops at the end of the first loaded window and cannot traverse further into the virtualized dataset.

Affected files: `useVirtualDataset.ts:591, 622-635`

---

## 2. Scope & Requirements

`useVirtualDataset.ts:591, 622-635`

---

## 3. Acceptance Criteria

- [x] Keyboard navigation total count is derived from rowCount (or the provider's total count) rather than the loaded page/window length.
- [x] Arrow-key navigation can move past the first window and trigger loading of subsequent windows as expected.
