# [BUG-044] Non-Reactive Provider Property Reads (`rowMap`, `sortList`, `filter.active`) in Computed and Watch Sources Break Vue Reactivity

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical / UI Reactivity)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern` / `KDataIterator.vue`, `KTree.vue`, `KDatatable.vue`
- **Related Files**: `packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue:108-109, 168`, `packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue:179-184`, `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue:354-362, 413`, `packages/katlux-preset-modern/components/KDatatable/KDatatable.vue:9-10, 352-360`
- **Assignee**: Unassigned

---

## Description

Data providers in `@katlux/providers` utilize `markRaw()` (setting `__v_skip = true`) to prevent Vue's reactive proxy overhead on large datasets.

However, several UI components directly read non-reactive provider properties inside Vue `computed()` properties or `watch()` sources:
- `dp.rowMap`
- `props.dataProvider.sortList`
- `props.dataProvider.filter?.active` (modern template header)

Because `__v_skip` objects are ignored by Vue's reactivity tracking:
1. When sorting, filtering, or row maps mutate inside the provider, Vue's dependency tracker does not detect the property read.
2. The `computed()` properties and `watch()` callbacks do not re-evaluate when provider state changes.
3. The UI only updates when an unrelated reactive property (e.g. local hover or window resize) happens to trigger re-rendering.

---

## Acceptance Criteria

1. **Reactivity Bridge via State Event Bus / Version Counters**:
   - Instead of reading non-reactive properties directly from `__v_skip` provider instances inside `computed()`, components must track reactive state tokens (e.g., `dataProvider.stateVersion`, event emitters `onSortChanged`, `onFilterChanged`, `onDataChanged`, or reactive composable bridges `useDataProvider()`).
2. **Template Directives Audit**:
   - Ensure `KDataIterator`, `KTree`, default `KDatatable`, and modern `KDatatable` listen to reactive provider events to invalidate cached computed results.
3. **Automated Component Tests**:
   - Add component tests verifying that mutating `dataProvider.sortList` or `dataProvider.filter` immediately re-renders table headers and row orders without requiring unrelated UI interaction.
