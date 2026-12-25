# [TASK-021] KDatatable Mobile Responsive Card / Stacked Layout Mode

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern` / `KDatatable`
- **Assignee**: Unassigned
- **Updated**: 2026-12-22

---

## 1. Objective

Provide an opt-in or breakpoint-driven mobile card layout mode for `KDatatable` across all presets. On narrow mobile viewports (`<= 640px` or `<= 768px`), dense multi-column tabular grids can be difficult to read when requiring extensive horizontal scrolling. Card mode transforms each row into an independent, elevated vertical card with key-value pairs for visible fields, clear row selection affordances, and a dedicated action button bar at the bottom.

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Technical Notes

- Zero layout shift during pagination transitions.
- Rely on CSS custom properties: `--table-card-bg`, `--table-card-border`, `--table-card-radius`, `--table-card-shadow`.

---

## 4. Verification

- Command: `npx vitest run tests/pages/components/datatable.test.ts`
- Showcase page: `/components/datatable`

---

## 5. Acceptance Criteria

- [ ] Implement across all presets featuring `KDatatable` (`@katlux/toolkit` default preset and `@katlux/preset-modern`).
- [ ] Add `mobileLayout?: 'scroll' | 'card' | 'auto'` prop to `KDatatable` (default: `'scroll'`):
- [ ] Card Layout Structure & Semantics:
- [ ] Full slot compatibility: Named cell slots (`#cell-[fieldName]`) render transparently inside card value regions.
- [ ] State synchronization: Full bi-directional binding with `dataProvider`, pagination, selection, and sorting.
- [ ] Showcase documentation: Add interactive mobile layout toggle in `/components/datatable`.
- [ ] Unit tests verifying prop switching, slot rendering, and selection inside card mode.
