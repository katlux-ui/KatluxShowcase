# [DEBT-019] Virtual Table & Dataset Logic Duplication Across Presets (`useVirtualDataset` Bridge)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / Refactoring & Code Quality)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern` / `KDatatable.vue`, `KDataIterator.vue`
- **Related Files**: `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue:142-488`, `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue:144-490`, `packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue:100-243`
- **Assignee**: Unassigned

---

## Description

Approximately 350 lines of identical virtual windowing, row caching, delivered rows tracking, and selection bridge logic are copy-pasted across three components:
1. `@katlux/toolkit` default preset `KDatatable.vue`
2. `@katlux/preset-modern` `KDatatable.vue`
3. `@katlux/toolkit` default preset `KDataIterator.vue`

Recent commits attempting "separation of concerns" only removed a few lines per file while leaving the massive duplication in place. This duplication has already caused regressions:
- Modern preset desynchronized row height calculations (`BUG-038`).
- Cache invalidation and decrypted row tracking behave inconsistently across presets.
- Non-reactive provider property reads (`dp.rowMap`, `props.dataProvider.sortList`, `props.dataProvider.filter?.active`) inside computed and watcher sources on `__v_skip` objects break reactive updates.

---

## Acceptance Criteria

1. **Extract `useVirtualDataset` Composable**:
   - Create `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`.
   - Centralize delivered row caching, virtual row projection, page slice queueing, and reactive provider event listening.
2. **Eliminate Triplicate Implementations**:
   - Refactor default `KDatatable`, modern `KDatatable`, and `KDataIterator` to consume `useVirtualDataset`.
3. **Reactive Provider Bridge**:
   - Replace direct property reads on `__v_skip` provider instances with proper provider event subscriptions (`dataProvider.on('change', ...)`) or reactive wrapper refs.
4. **Automated Unit Tests**:
   - Add unit tests for `useVirtualDataset` verifying row caching, invalidation on sort/filter changes, and virtual viewport slice updates.
