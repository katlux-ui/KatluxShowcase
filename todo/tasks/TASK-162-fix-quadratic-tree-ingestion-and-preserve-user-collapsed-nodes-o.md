# [TASK-162] Fix quadratic tree ingestion and preserve user-collapsed nodes on chunk updates

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:50:51.788Z
- **Updated**: 2026-11-27

---

## 1. Objective

Tree ingestion is still quadratic (O(n^2)), and because the tree is rebuilt from scratch on every incoming chunk, nodes that the user manually collapsed under `expandedByDefault` are unexpectedly re-opened.

---

## 2. Scope & Requirements

- `CTreeClientDataProvider.ts:92-97`
- `CAPITreeClientDataProvider.ts:118-121`

---

## 3. Acceptance Criteria

- [x] Optimize tree ingestion to avoid quadratic complexity on incremental/chunked updates.
- [x] Preserve user-collapsed/expanded node state across chunk updates when expandedByDefault is enabled.
- [x] Add tests for incremental chunk ingestion performance and preserving collapsed node state.
