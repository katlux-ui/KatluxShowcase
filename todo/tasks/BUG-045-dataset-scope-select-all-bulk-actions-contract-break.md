# [BUG-045] Dataset-Scope "Select All" Breaks Bulk Actions Contract in Virtual Mode (`visible` Scope Fallback & Header Checkbox)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical / Functional)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` / `KBulkActions.logic.ts`, `KDatatable.vue`, `KTreeView.vue`, `KGantt.vue`
- **Related Files**: `packages/katlux-toolkit/src/runtime/presets/default/components/KBulkActions/KBulkActions.logic.ts:21-22, 117-137`, `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue:227-262`, `packages/katlux-toolkit/src/runtime/presets/default/components/KTreeView/KTreeView.vue:3-20`
- **Assignee**: Unassigned

---

## Description

1. **Empty Selection Array in Virtual Mode Bulk Actions**:
   - In virtual scrolling mode, `selectAllScope` defaults to `'dataset'`.
   - Because virtual records cannot be completely enumerated in memory on the client, bulk actions that do not define an explicit `visible` scope receive an empty array (`[]`) along with non-enumerable flags (`isAllSelected`, `unselectedRows`, `filter`).
   - Legacy action handlers expecting an array of row objects (e.g. `items.forEach(deleteItem)`) iterate over an empty array and silently do nothing, giving the false impression of success without executing any mutations.

2. **Filtered Selection Invariant**:
   - When a filter is actively applied, clicking the header checkbox marks the *entire* dataset as selected instead of restricting selection to the filtered subset.

3. **Missing Prop Forwarding in Hierarchy Components**:
   - `KTreeView` and `KGantt` fail to forward `selectAllScope` to their internal selection engines.

---

## Acceptance Criteria

1. **Explicit Bulk Action Execution Signature**:
   - In `KBulkActions`, if an action requires an array of items but `scope: 'dataset'` is active, provide an explicit warning or fallback mechanism (or require actions to declare whether they support query-based dataset operations vs. enumerated row arrays).
2. **Filtered "Select All" Boundary**:
   - When filters are active, "Select All" must bind to the filtered query scope rather than all records in the table.
3. **Prop Forwarding in `KTreeView` & `KGantt`**:
   - Pass `selectAllScope` consistently through `KTreeView` and `KGantt` selection state managers.
4. **Automated Component Tests**:
   - Add tests verifying bulk actions receive correct items or execution context in both paged and virtual scroll modes.

---

## Resolution

- **Strict Client/Server Parity (No Artificial "Visible" Fallback)**:
  `scope: 'visible'` fallback was removed as an anti-pattern. In virtual scrolling or dataset-scope selection, bulk actions pass `(payload, true, filter)` where `payload` is `[]`. It is the developer's responsibility to inspect `isAllSelected` (or the 2nd argument) and execute query-level mutations (`dataProvider.deleteWhere({ filter, unselected })`). An informative developer warning is logged when `selectAll` is triggered with empty `selectedRows`.
- **Query & Filter Boundary Invariant**:
  When active filters change, `selectAll`, `selectedRows`, and `unselectedRows` automatically reset to prevent cross-query selection leakage.
- **Full Hierarchy & Component Prop Forwarding**:
  `selectAllScope`, `unselectedRows`, and `filter` are comprehensively forwarded through `KDatatable` (default & modern), `KDataIterator`, `KTreeView`, and `KGantt`.
- **Skill Files & MCP Tools Integration**:
  Documented the unified `(selectedRows, isAllSelected, filter)` contract and client/server parity across `.agents/skills/` and `packages/katlux-mcp`.
