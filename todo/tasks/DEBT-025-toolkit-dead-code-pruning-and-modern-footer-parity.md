# [DEBT-025] Toolkit Dead Code Pruning, Deep Watcher Optimization & Modern KDatatable Footer Virtual Parity (Minor Audit Findings)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / Toolkit Performance & Clean Code)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern` / `KDatatable.vue`, `KBulkActions.vue`, `KTree.vue`, `KGantt.vue`
- **Related Files**: `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue`, `packages/katlux-preset-modern/components/KDatatable/KDatatable.vue`, `apps/showcase/pages/components/`
- **Assignee**: Unassigned

---

## Description

The audit identified several dead code branches, reactivity overheads, and component parity omissions across `@katlux/toolkit`:

1. **Dead `isRef(ps)` Legacy Ref-API Branches**:
   - `isRef(ps)` checks and legacy Ref-API fallback branches remain scattered across multiple components despite the transition to standard reactive props and `useDataProvider` composables.

2. **Expensive `deep: true` Watchers on Decrypted Rows**:
   - Components watch decrypted row arrays with `{ deep: true }`, creating unnecessary traversal overhead on large arrays of objects.

3. **Virtual Component Measured Height vs Prop Fallback**:
   - Virtual scroll calculations and virtual keyboard inputs fall back to static prop heights instead of measuring dynamic DOM element geometry.

4. **Inert Selection Refs in `KGantt.logic`**:
   - Selection `ref` variables in `KGantt.logic` are inert because selection state is actually managed internally by `KTreeView`.

5. **Direct Access to Private `_allVisibleRowsCache`**:
   - `KTree` accesses private internal cache property `_allVisibleRowsCache` rather than using the public getter or bridge accessor.

6. **Modern `KDatatable` Pagination Emits & Layout Differentiation**:
   - In `preset-modern/components/KDatatable/KDatatable.vue`, ensure `KPagination` emits `update:currentPage` and `update:pageSize` events consistently. Note: `KBulkActions` is intentionally placed in the top `.header` bar in the modern preset to showcase layout differentiation across presets rather than duplicating the default preset's footer layout.

7. **Redundant Provider Instantiation in `KBulkActions`**:
   - `KBulkActions` instantiates a brand new provider instance for internal comboboxes on every render/instance instead of reusing a shared or prop-passed provider.

8. **Regex-Based `sanitizeHtml`**:
   - `sanitizeHtml` relies on regex parsing, providing only shallow defense-in-depth rather than full AST-based HTML sanitization.

9. **Duplicate Showcase Pages**:
   - Showcase contains redundant duplicate pages: `MultiTabsGroup.vue` and `KMultiTabsGroup.vue`.

---

## Acceptance Criteria

1. **Prune Dead Ref API Code**:
   - Remove dead `isRef(ps)` branches and deprecated Ref-API shims across toolkit components.
2. **Optimize Watchers**:
   - Replace `{ deep: true }` watchers on row arrays with shallow or version-counter-based watchers.
3. **Modern KDatatable Pagination Alignment**:
   - Emit `update:currentPage` and `update:pageSize` consistently from pagination in `preset-modern` (preserving top `.header` bulk action positioning).
4. **Clean Up Private Cache Access**:
   - Replace direct access to `_allVisibleRowsCache` in `KTree` with public API methods.
5. **Combobox Provider Reuse**:
   - Reuse existing data provider instances in `KBulkActions` instead of instantiating new providers per render.
6. **Prune Duplicate Showcase Page**:
   - Delete `MultiTabsGroup.vue` in favor of standard `KMultiTabsGroup.vue`.
