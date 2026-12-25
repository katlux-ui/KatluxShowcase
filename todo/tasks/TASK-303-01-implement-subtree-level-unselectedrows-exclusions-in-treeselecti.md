# [TASK-303-01] Implement subtree-level unselectedRows exclusions in treeSelectionHelpers and useVirtualDataset

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-303`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T00:16:16.885Z

---

## 1. Objective

In `selectAll: false` mode, unchecking a single child under a selected parent removes the parent from `selectedRows` and `pendingSelectedParents`, breaking lazy selection propagation for unloaded sibling/descendant pages and forcing O(N) materialization of large subtrees.

---

## 2. Scope & Requirements

- `packages/katlux-toolkit/src/runtime/composables/virtualDataset/treeSelectionHelpers.ts`: Update `createTreeSelectionEvaluator`, `computeNextTreeToggleState`, and `computePageScopedSelectAllRows` to support subtree-scoped exclusions in `unselectedRows`.
- `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`: Update `syncTreeNodesAndPendingSelection`, `isRowSelected`, `isRowIndeterminate`, and `isIndeterminate` for subtree-level exclusions.
- `packages/katlux-toolkit/src/runtime/components/KTreeView/KTreeView.logic.ts`: Align helper wiring with subtree-level exclusions.
- `packages/katlux-toolkit/tests/composables/useVirtualDataset.treeSelection.spec.ts`, `helpers.spec.ts`, and `KTreeView.logic.spec.ts`: Add unit tests for paginated server trees with subtree exclusions.

---

## 3. Acceptance Criteria

- [ ] Selecting a parent node represents the subtree as selected without requiring all descendants to be materialized in `selectedRows`.
- [ ] Unchecking a child of a selected parent keeps the parent selected, records the child in `unselectedRows`, renders the parent as `indeterminate`, and continues propagating selection to unloaded sibling/descendant pages as they load.
- [ ] Nested re-selection and unselection under an excluded branch work symmetrically and clear redundant exclusions when all loaded children match.
- [ ] Unit tests cover client and paginated server tree providers (expand, uncheck child, collapse, scroll additional pages) and `npm run ai:test` / `npm run ai:check` pass.
