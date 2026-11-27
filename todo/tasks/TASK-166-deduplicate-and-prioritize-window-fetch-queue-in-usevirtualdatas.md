# [TASK-166] Deduplicate and prioritize window fetch queue in useVirtualDataset

- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:47.236Z
- **Updated**: 2026-11-27

---

## 1. Objective

The window fetch queue in `useVirtualDataset` operates as an un-deduplicated FIFO queue. During a fast scroll or drag, up to 120+ window fetches can be queued sequentially, forcing the currently visible window to wait for all stale, out-of-view fetches to complete before rendering.

Affected files: `useVirtualDataset.ts:246-307`

---

## 2. Scope & Requirements

`useVirtualDataset.ts:246-307`

---

## 3. Acceptance Criteria

- [x] Deduplicate pending/queued window fetch requests.
- [x] Cancel or drop stale out-of-view window fetches (e.g., LIFO/latest-window priority or AbortController) so the currently visible window loads immediately without waiting on obsolete requests.
