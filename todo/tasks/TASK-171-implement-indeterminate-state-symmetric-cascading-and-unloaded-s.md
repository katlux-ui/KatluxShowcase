# [TASK-171] Implement indeterminate state, symmetric cascading, and unloaded server children in tree selection

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:51.244Z
- **Updated**: 2026-11-28

---

## 1. Objective

Tree selection in `useVirtualDataset` and `treeSelectionHelpers` does not implement an indeterminate ("partially selected") state. Cascading selection is asymmetric, and unloaded server-side child nodes are not accounted for during parent/child selection.

Affected files: `useVirtualDataset.ts:507-548`, `virtualDataset/treeSelectionHelpers.ts:18`

---

## 2. Scope & Requirements

`useVirtualDataset.ts:507-548`, `virtualDataset/treeSelectionHelpers.ts:18`

---

## 3. Acceptance Criteria

- [x] Implement indeterminate / partially selected state for parent nodes when only a subset of children are selected.
- [x] Make selection cascading symmetric between parent and children.
- [x] Properly handle unloaded server-side children in tree selection state and cascading.
