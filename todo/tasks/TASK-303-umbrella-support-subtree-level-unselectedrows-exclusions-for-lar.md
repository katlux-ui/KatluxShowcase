# [TASK-303] Umbrella: Support subtree-level unselectedRows exclusions for large tree parent selections

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`)
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T00:16:11.954Z
- **Updated**: 2026-12-25

---

## 1. Objective

When a parent node with many or paginated server children is selected in `selectAll: false` mode, unchecking a single child currently removes both the child and the parent from `selectedRows` and deletes the parent from `pendingSelectedParents`. Unloaded sibling/descendant pages then stop inheriting selection when expanded or scrolled, and materializing all children in `selectedRows` is O(N) instead of O(1).

Supporting subtree-level exclusions via `unselectedRows` lets a selected parent with many children minus a few unchecked descendants be represented compactly as `selectedRows: [P]`, `unselectedRows: [C1]`.

---

## 2. Scope & Requirements

- Umbrella task coordinating subtree-level `unselectedRows` exclusions across `@katlux/toolkit` selection composables, presets/`KBulkActions`, and docs/MCP/skills.

---

## 3. Subtasks

- [ ] **TASK-303-01**: Implement subtree-level unselectedRows exclusions in treeSelectionHelpers and useVirtualDataset (`[ ] TODO`)
- [ ] **TASK-303-02**: Update KDatatable and KBulkActions presets for subtree-level unselectedRows (`[ ] TODO`)
- [ ] **TASK-303-03**: Document subtree-level unselectedRows exclusions in showcase docs, MCP manifests, and skills (`[ ] TODO`)

---

## 4. Acceptance Criteria

- [ ] Subtree-level `unselectedRows` exclusion model implemented in `@katlux/toolkit` (`treeSelectionHelpers.ts`, `useVirtualDataset.ts`, `KTreeView.logic.ts`) with unit tests.
- [ ] `KDatatable` (default & modern presets) and `KBulkActions` support non-empty `unselectedRows` when `selectAll` is `false`.
- [ ] Showcase docs, MCP manifests (rebuilt), and skills document the subtree exclusion contract.
