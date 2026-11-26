# [TASK-208] Remove loadMore and hasMore from DataProviders, docs, and tests

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/providers`, `@katlux/toolkit`
- **Type**: `Refactor`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:34.923Z

---

## 1. Objective

`loadMore()` and `hasMore` are being removed from Katlux DataProviders prior to open-sourcing. Removing them eliminates broken accumulation/filter-reset state across client and server providers and simplifies the provider API surface.

---

## 2. Scope & Requirements

- ADataProvider and all client/server flat & tree DataProvider subclasses
- Any toolkit components, composables, showcase pages, skill docs, and unit tests referencing loadMore or hasMore

---

## 3. Notes

Replaces obsolete draft tasks TASK-138, TASK-156, and TASK-200 per architectural decision to remove loadMore and hasMore.

---

## 4. Acceptance Criteria

- [ ] Remove loadMore, hasMore, _loadedThroughPage, and _loadedQuerySignature from ADataProvider and all client/server DataProvider subclasses
- [ ] Remove or migrate any toolkit component, composable, or showcase references to loadMore/hasMore
- [ ] Update provider skill documentation and tests (removing obsolete loadMore/hasMore specs)
- [ ] npm run ai:check and npm run ai:test pass
