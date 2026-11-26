# [TASK-161] Implement chunk/batch eviction in CFlatClientDataProvider and type maxCachedBatches

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:50:51.019Z
- **Updated**: 2026-11-26

---

## 1. Objective

`_evictOldestBatchesIfNeeded` is never called anywhere in `CFlatClientDataProvider.ts`, `maxCachedBatches` is missing from the options type and is read via `as any`, and `allData` grows unboundedly. A "branch" test only verifies that the option is stored, not that eviction actually happens.

---

## 2. Scope & Requirements

- `CFlatClientDataProvider.ts:48, 83, 91-111`

---

## 3. Acceptance Criteria

- [ ] Add maxCachedBatches to the proper options TypeScript interface/type (remove as any).
- [ ] Call _evictOldestBatchesIfNeeded at the appropriate cache/batch insertion points so allData / cached batches stay bounded.
- [ ] Add unit tests verifying that oldest batches are actually evicted when maxCachedBatches is exceeded.
