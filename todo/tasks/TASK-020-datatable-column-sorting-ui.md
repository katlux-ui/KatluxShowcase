# [TASK-020] KDatatable Built-in Interactive Column Sorting UI (Single & Multi-Sort with Baseline State)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit`, `@katlux/providers`, `@katlux/presets`, `@katlux/preset-modern` / `KDatatable`, `ADataProvider`
- **Assignee**: Unassigned
- **Updated**: 2026-12-22

---

## 1. Objective

Provide an opt-in, clean in-header sorting UI across all presets featuring a `KDatatable` implementation (`@katlux/toolkit` default preset and `@katlux/preset-modern`). When enabled via `allowSortButtons`, headers render dedicated ascending and descending icon buttons.

The component supports configurable sorting modes (`sortMode: 'single' | 'multi'`) and guarantees **Zero Shadow State** by treating `ADataProvider` as the single source of truth. Crucially, deactivating active sorts does not blindly wipe out state to an empty array; instead, it safely restores the **developer's initial baseline sort** (`dataProvider.resetSort()`), handling both visible (represented) and hidden/backend (unrepresented) initial sort fields gracefully.

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Technical Notes

- **Zero Shadow State**: `KDatatable` never stores local sort refs; header states are pure reactive computed projections of `dataProvider.sortList`.
- Use scoped SCSS and CSS custom properties (`--table-sort-icon-muted`, `--table-sort-icon-active`, `--table-sort-badge-bg`).

---

## 4. Verification

- Command: `npm run ai:test:changed`
- Full suite: `npm run ai:test`
- Showcase page: `/components/datatable`

---

## 5. Acceptance Criteria

- [ ] Retain `_initialSortList: IDataSort[]` in `ADataProvider` captured at construction time (`options.sortList`).
- [ ] Expose `initialSortList: IDataSort[]` getter on `ADataProvider`.
- [ ] Add `resetSort(immediate: boolean = false): void` method on `ADataProvider`:
- [ ] `allowSortButtons?: boolean | string[]` (default: `false`):
- [ ] `sortMode?: 'single' | 'multi'` (default: `'single'`):
- [ ] **Single-Sort Mode (`sortMode="single"`)**:
- [ ] **Multi-Sort Mode (`sortMode="multi"`)**:
- [ ] **Represented vs Unrepresented Initial Sorts**:
- [ ] Render dual-button icon group (Asc and Desc icons using `chevron` or `arrow` SVGs) in sortable headers:
- [ ] Custom `headerSlots` retain precedence and receive scoped slot props: `{ column, sortDirection, sortPriority, toggleSort }`.
- [ ] Accessibility (WCAG 2.1 AA):
- [ ] Update `/components/datatable` in showcase with:
- [ ] Update `.agents/skills/katlux-components/SKILL.md` (and atomic `KDatatable.md`).
- [ ] Comprehensive unit tests:
