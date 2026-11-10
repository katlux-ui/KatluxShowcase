# [TASK-021] KDatatable Mobile Responsive Card / Stacked Layout Mode

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern` / `KDatatable`
- **Assignee**: Unassigned

---

## Description
Provide an opt-in or breakpoint-driven mobile card layout mode for `KDatatable` across all presets. On narrow mobile viewports (`<= 640px` or `<= 768px`), dense multi-column tabular grids can be difficult to read when requiring extensive horizontal scrolling. Card mode transforms each row into an independent, elevated vertical card with key-value pairs for visible fields, clear row selection affordances, and a dedicated action button bar at the bottom.

---

## Acceptance Criteria
- [ ] Implement across all presets featuring `KDatatable` (`@katlux/toolkit` default preset and `@katlux/preset-modern`).
- [ ] Add `mobileLayout?: 'scroll' | 'card' | 'auto'` prop to `KDatatable` (default: `'scroll'`):
  - `'scroll'`: Preserves standard horizontal table scrolling.
  - `'card'`: Always renders rows as individual stacked cards.
  - `'auto'`: Automatically switches to card layout on viewports below `--breakpoint-md` (768px) or customizable `cardBreakpoint`.
- [ ] Card Layout Structure & Semantics:
  - Accessible table roles or list markup with `aria-label`.
  - Card Header: Primary identifier / title column and selection checkbox (when `bulkActions` enabled).
  - Card Body: Column label-value pairs (`<dt>` / `<dd>` or CSS grid) using `columnHeaders`.
  - Card Footer: `rowActions` aligned across the bottom with touch-friendly tap targets (`min-height: 36px`).
- [ ] Full slot compatibility: Named cell slots (`#cell-[fieldName]`) render transparently inside card value regions.
- [ ] State synchronization: Full bi-directional binding with `dataProvider`, pagination, selection, and sorting.
- [ ] Showcase documentation: Add interactive mobile layout toggle in `/components/datatable`.
- [ ] Unit tests verifying prop switching, slot rendering, and selection inside card mode.

---

## Technical Notes
- Zero layout shift during pagination transitions.
- Rely on CSS custom properties: `--table-card-bg`, `--table-card-border`, `--table-card-radius`, `--table-card-shadow`.

---

## Verification
- Command: `npx vitest run tests/pages/components/datatable.test.ts`
- Showcase page: `/components/datatable`
