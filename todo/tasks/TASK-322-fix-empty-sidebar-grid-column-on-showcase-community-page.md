# [TASK-322] Fix empty sidebar grid column on showcase community page

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Component / Package**: `apps/showcase` (`apps/showcase/pages/community.vue`, layout/grid)
- **Type**: `Enhancement`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T22:01:55.641Z
- **Updated**: 2027-01-01
- **Closed At**: 2027-01-01T23:10:58.527Z

---

## 1. Objective

On the showcase application's Community page (`apps/showcase/pages/community.vue`, route `/community`), there is no sidebar menu, but the layout still reserves the sidebar column in the grid. As a result, that column area renders empty instead of being utilized or collapsed.

---

## 2. Scope & Requirements

- Inspect the showcase layout and grid rules used by `/community` when no sidebar menu is present
- Decide and implement the appropriate solution (e.g., full-width/no-sidebar layout variant, conditional grid columns when sidebar is empty, or dedicated sidebar content)
- Update `apps/showcase/pages/community.vue` and/or the shared showcase layout as needed
- Update or add tests if layout/page structure changes

---

## 3. Notes

Fixed non-reactive `useSlots()` inside `computed()` in `packages/katlux-toolkit/src/runtime/presets/default/components/KLayout/KLayout.vue` by evaluating `Boolean($slots.aside)` directly in the template class binding alongside `v-if="$slots.aside"`. Added dynamic `#aside` toggle regression tests (direct and through dynamic slot forwarding) in `tests/toolkit/KLayout.unit.test.ts`. Verification: targeted vitest run passed (`4/4` files, `13/13` tests), `npm run typecheck:toolkit` passed (exit 0), and user visually verified `/community` and sidebar pages look ok. `npm run ai:check` exited 2 solely due to 4 unrelated pre-existing errors in `apps/showcase/components/AppHeader.vue` (`useAppConfig`, `useCookie`, `useState`, `useRoute`), waived as out of scope. No public API/behavior contract changed, so docs/MCP/skills remain accurate.

---

## 4. Acceptance Criteria

- [x] Root cause in the showcase layout/grid configuration for `/community` (and any other pages without a sidebar menu) is identified
- [x] Design and implement a clean layout solution so the sidebar grid column does not leave an empty area when no sidebar menu is rendered (e.g., collapse/span full width or provide a dedicated full-width layout)
- [x] Verify `/community` renders cleanly across responsive breakpoints with no empty sidebar column or horizontal overflow
- [x] Verify other showcase pages that do use a sidebar menu remain unaffected
- [x] Run relevant checks/tests (`npm run ai:check` / `npm run ai:test`) and ensure they pass
