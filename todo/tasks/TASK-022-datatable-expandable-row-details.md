# [TASK-022] KDatatable Mobile Master-Detail & Expandable Row Details Mode

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern` / `KDatatable`
- **Assignee**: Unassigned
- **Updated**: 2026-12-22

---

## 1. Objective

Implement master-detail and expandable row capabilities for `KDatatable`. On space-constrained screens or mobile viewports, displaying every column simultaneously creates information overload. Master-Detail mode allows displaying only primary columns (e.g. ID, Title, Status) in the compact master row, while non-primary or secondary fields collapse into an expandable accordion panel beneath each row, or open into a slide-over / bottom sheet upon tapping a row.

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Technical Notes

- Maintain independent expansion state (`expandedRowIds: Set<any>`) or single-expansion accordion mode (`accordionSingle?: boolean`).
- Seamless integration with virtual scrolling (`itemHeight` recalculation or fixed expansion heights).

---

## 4. Verification

- Command: `npx vitest run tests/pages/components/datatable.test.ts`
- Showcase page: `/components/datatable`

---

## 5. Acceptance Criteria

- [ ] Add `expandable?: boolean` and `mobileDetailMode?: 'accordion' | 'sheet' | 'none'` props to `KDatatable`.
- [ ] Add `#row-details="{ row, index, close }"` template slot for custom rich detail views.
- [ ] Automatic fallback accordion: If `#row-details` is not provided, automatically renders non-primary columns (or fields flagged as secondary via `secondaryFields?: string[]`) inside an animated expansion drawer.
- [ ] Interactive expand/collapse controls:
- [ ] Smooth expand/collapse transition animations adhering to `--transition-normal`.
- [ ] Keyboard accessibility: `Enter` / `Space` on row or toggle button toggles expansion; `Escape` collapses expanded row.
- [ ] Works across both default preset and `preset-modern`.
- [ ] Unit tests for expansion state tracking, slot binding, keyboard triggers, and event emissions (`@row-expand`, `@row-collapse`).
