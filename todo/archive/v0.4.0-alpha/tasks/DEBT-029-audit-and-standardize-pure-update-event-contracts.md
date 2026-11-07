# [DEBT-029] Audit and Standardize Pure Vue 3 'update:*' Event Contracts Across Toolkit Components

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / API Architecture & Clean Code)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern` / `KDataIterator`, `KCombobox`, `KTreePicker`, `KGantt`, `KTreeView`
- **Related Files**: 
  - `packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.logic.ts`
  - `packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.global.vue`
  - `packages/katlux-toolkit/src/runtime/components/KCombobox/KCombobox.logic.ts`
  - `packages/katlux-toolkit/src/runtime/components/KTreePicker/KTreePicker.global.vue`
  - `packages/katlux-toolkit/src/runtime/components/KGantt/KGantt.global.vue`
  - `apps/showcase/pages/components/`
  - `.agents/skills/katlux-components/`
- **Assignee**: Unassigned

---

## Description

Following the decision to migrate `KDatatable` to pure Vue 3 `update:*` contracts (removing legacy `page-change`, `sort-change`, and `filter-change`), an audit is required across the entire `@katlux/toolkit` repository to eliminate redundant event emissions, conflicting prop aliases, and non-standard `-change` events.

Modern Vue 3 and Nuxt UI architecture unifies state binding and event listening under single `update:<prop>` contracts. Emitting duplicate `-change` events doubles event bus overhead, causes potential ping-pong loops in bidirectional bindings, and creates confusion in developer experience and TypeScript IntelliSense.

### Specific Audit Findings to Address

1. **`KDataIterator` Redundant & Aliased Emits**:
   - Currently emits:
     - `update:page`, `update:currentPage`, AND `page-change`
     - `update:itemsPerPage` AND `update:pageSize`
     - `update:search` AND `search-change`
   - **Resolution**: Standardize strictly on `update:currentPage`, `update:pageSize`, and `update:search`. Prune redundant aliases and `-change` events.

2. **`KCombobox` and `KTreePicker` Custom State Events**:
   - Currently emit `scroll-state-change` instead of standardizing on `update:scrollState` or provider-backed state.

3. **`KGantt` Action Events Alignment**:
   - Review `task-change` vs `update:tasks` or structured action events to maintain consistency across data-bound components.

4. **Form Inputs & Pickers Audit**:
   - Ensure all input/picker components (`KInput`, `KSelect`, `KDatePicker`, `KCheckbox`, `KSwitch`) rely strictly on `update:modelValue` (or named `update:<prop>`) without uncoordinated legacy `@change` or `@input` payload duplicates.

5. **Showcase and Skill Documentation Alignment**:
   - Update Showcase tables and `.agents/skills/katlux-components/` specifications to document pure `update:*` contracts consistently.

---

## Acceptance Criteria

1. **KDataIterator Event Cleanup**:
   - Remove `page-change`, `search-change`, and alias duplicates (`update:page`, `update:itemsPerPage`). Retain only `update:currentPage`, `update:pageSize`, `update:search`.
2. **Component Event Consistency**:
   - Replace or deprecate arbitrary `-change` events with standard `update:<prop>` contracts across `KCombobox`, `KTreePicker`, and related components.
3. **No Dual Dispatches**:
   - Ensure no toolkit component dispatches both `update:foo` and `foo-change` for the same state mutation.
4. **Documentation & Skill Sync**:
   - Showcase pages and skill markdown files updated to reflect pure `update:*` conventions.
5. **Test Coverage**:
   - Unit tests updated to verify `update:*` emits exclusively with zero regressions.
