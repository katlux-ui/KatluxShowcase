# [BUG-047] Fix Failing Unit Tests in Layout Mobile Menu & KDatatable Dataset Selection Readonly Error

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High / Test Suite Green Baseline)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `apps/showcase`, `@katlux/toolkit` / `default.vue`, `KDatatable.vue`, `useVirtualDataset.ts`
- **Related Files**: `tests/pages/layout-mobile-menu.test.ts`, `tests/toolkit/KDatatable.dataset-selection.test.ts`, `apps/showcase/layouts/default.vue`, `packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.vue`
- **Assignee**: Unassigned

---

## Description

Running `npm run ai:test` reveals 23 test failures blocking the test suite green baseline:

1. **Showcase Default Layout Mobile Menu (`tests/pages/layout-mobile-menu.test.ts`)**:
   - `renders mobile section bar with section badge and active label`:
     - Expected: `"Components"`
     - Received: `"Menu"`
     - The section detection logic in `apps/showcase/layouts/default.vue` falls back to generic `"Menu"` instead of correctly parsing route paths like `/components/datatable`.
   - `filters items in mobile search box when query is typed`:
     - `expected 0 to be greater than 0` for `.search-result-link` matches.

2. **KDatatable Dataset-Scope Selection (`tests/toolkit/KDatatable.dataset-selection.test.ts`)**:
   - Fails due to unexpected console warnings:
     `[Vue warn] Write operation failed: computed value is readonly`
   - During `selectAllScope: 'dataset'` and `selectAllScope: 'page'` toggling, computed selection properties are directly mutated instead of using writable computeds or reactive state variables, violating console hygiene assertions.

---

## Acceptance Criteria

1. **Mobile Section Detection & Active Label**:
   - Fix section extraction logic in `apps/showcase/layouts/default.vue` to resolve the active route prefix (e.g. `/components/` -> `"Components"`, `/providers/` -> `"Providers"`).
2. **Mobile Menu Search Filtering**:
   - Ensure the mobile search filter correctly indexes navigation links and renders `.search-result-link` items when queries like `"Datatable"` are typed.
3. **KDatatable Readonly Computed Fix**:
   - Convert selection computed wrappers to writable computeds (`get`/`set`) or dispatch selections through provider/composable handlers without attempting direct writes to readonly computed refs.
4. **Clean Test Pass**:
   - Both `layout-mobile-menu.test.ts` and `KDatatable.dataset-selection.test.ts` pass with zero failures and zero unhandled console warnings via `npm run ai:test`.
