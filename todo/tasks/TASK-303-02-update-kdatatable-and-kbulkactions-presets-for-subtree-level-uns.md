# [TASK-303-02] Update KDatatable and KBulkActions presets for subtree-level unselectedRows

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` & `@katlux/preset-modern` (`KDatatable`, `KBulkActions`)
- **Type**: `Feature`
- **Parent Task**: `TASK-303`
- **Related Tasks**: TASK-303-01
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T00:16:20.906Z

---

## 1. Objective

`KDatatable` (`selectedInfoText`) and `KBulkActions` currently assume `unselectedRows` is only meaningful when global `selectAll === true`. Once subtree-level exclusions populate `unselectedRows` with `selectAll: false`, UI summaries and bulk action behavior must handle both lists.

---

## 2. Scope & Requirements

- `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue` and `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue`: Update selection summary text for non-empty `unselectedRows` with `selectAll: false`.
- `KBulkActions` (default and modern presets): Handle and pass `unselectedRows` alongside `selectedRows` when `selectAll: false`.

---

## 3. Acceptance Criteria

- [ ] `KDatatable` (default and modern presets) displays accurate selection/exclusion summary text when `selectAll` is `false` and `unselectedRows` is non-empty.
- [ ] `KBulkActions` (default and modern presets) handles and forwards non-empty `unselectedRows` alongside `selectedRows` even when `selectAll` is `false`.
- [ ] `npm run ai:check` and affected component tests pass with zero errors.
