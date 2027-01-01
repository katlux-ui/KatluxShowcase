# [TASK-322] Fix empty sidebar grid column on showcase community page

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Component / Package**: `apps/showcase` (`apps/showcase/pages/community.vue`, layout/grid)
- **Type**: `Enhancement`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T22:01:55.641Z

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

## 3. Acceptance Criteria

- [ ] Root cause in the showcase layout/grid configuration for `/community` (and any other pages without a sidebar menu) is identified
- [ ] Design and implement a clean layout solution so the sidebar grid column does not leave an empty area when no sidebar menu is rendered (e.g., collapse/span full width or provide a dedicated full-width layout)
- [ ] Verify `/community` renders cleanly across responsive breakpoints with no empty sidebar column or horizontal overflow
- [ ] Verify other showcase pages that do use a sidebar menu remain unaffected
- [ ] Run relevant checks/tests (`npm run ai:check` / `npm run ai:test`) and ensure they pass
