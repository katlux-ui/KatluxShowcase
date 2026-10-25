# [TASK-020] KDatatable Built-in Interactive Column Sorting UI (Single & Multi-Sort with Baseline State)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/providers`, `@katlux/presets`, `@katlux/preset-modern` / `KDatatable`, `ADataProvider`
- **Assignee**: Unassigned

---

## Description
Provide an opt-in, clean in-header sorting UI across all presets featuring a `KDatatable` implementation (`@katlux/toolkit` default preset and `@katlux/preset-modern`). When enabled via `allowSortButtons`, headers render dedicated ascending and descending icon buttons.

The component supports configurable sorting modes (`sortMode: 'single' | 'multi'`) and guarantees **Zero Shadow State** by treating `ADataProvider` as the single source of truth. Crucially, deactivating active sorts does not blindly wipe out state to an empty array; instead, it safely restores the **developer's initial baseline sort** (`dataProvider.resetSort()`), handling both visible (represented) and hidden/backend (unrepresented) initial sort fields gracefully.

---

## Acceptance Criteria

### 1. Data Layer Enhancements (`@katlux/providers`)
- [ ] Retain `_initialSortList: IDataSort[]` in `ADataProvider` captured at construction time (`options.sortList`).
- [ ] Expose `initialSortList: IDataSort[]` getter on `ADataProvider`.
- [ ] Add `resetSort(immediate: boolean = false): void` method on `ADataProvider`:
  - Restores `_sortList` to a clone of `_initialSortList`.
  - Dispatches `sortList` change notification and triggers data reload / row re-sort.

### 2. KDatatable Props (`@katlux/toolkit` & `@katlux/preset-modern`)
- [ ] `allowSortButtons?: boolean | string[]` (default: `false`):
  - `true`: enable sort buttons on all visible columns.
  - `string[]`: enable sort buttons only on specified column fields.
  - `false`: disabled for backwards compatibility (headers remain static text).
- [ ] `sortMode?: 'single' | 'multi'` (default: `'single'`):
  - `'single'`: activating any column sort replaces `sortList` with that single column.
  - `'multi'`: activating column sorts appends to `sortList`, supporting multi-level sorting.

### 3. Sorting Interaction & Baseline Reset Logic
- [ ] **Single-Sort Mode (`sortMode="single"`)**:
  - Clicking an inactive Asc/Desc button sets `dataProvider.setSortList([{ field, direction }])`.
  - Clicking the *already active* button:
    - If user had overridden the initial baseline sort (current `sortList` ≠ `_initialSortList`): triggers `dataProvider.resetSort()`, cleanly reverting to developer's default.
    - If current sort is already at initial baseline (or if no initial sort was defined): deactivates to neutral (`dataProvider.setSortList([])`), allowing the user to view unsorted data.
  - Clicking the opposite direction on the active column directly switches direction (`asc` ↔ `desc`).
- [ ] **Multi-Sort Mode (`sortMode="multi"`)**:
  - Clicking an inactive Asc/Desc button appends or updates that column in `dataProvider.sortList`.
  - If `sortList.length > 1`, display a compact priority number badge (`¹`, `²`, etc. or `1`, `2`) beside the active direction indicator.
  - Clicking the *already active* button removes *only that field* from `sortList`.
  - If all user-interactive columns are deactivated:
    - If initial baseline sorts exist and were overridden: triggers `dataProvider.resetSort()`.
    - If table was already at baseline and user clears the last baseline column: clears to empty (`[]`).
- [ ] **Represented vs Unrepresented Initial Sorts**:
  - **Represented Initial Sort**: If `_initialSortList` targets a visible column (e.g. `[{ field: 'created_at', direction: 'desc' }]`), its header button mounts in active highlighted state immediately on initial render. Overriding it switches active highlight; resetting it restores the active highlight on `created_at`.
  - **Unrepresented Initial Sort**: If `_initialSortList` targets a field not present in table columns (or excluded by `allowSortButtons`), all visible headers mount in neutral state while rows remain sorted by the provider. User column clicks override the sort; deactivating all user sorts calls `resetSort()`, restoring the dataset to the unrepresented baseline order.

### 4. Header UI, Styling & Accessibility
- [ ] Render dual-button icon group (Asc and Desc icons using `chevron` or `arrow` SVGs) in sortable headers:
  - **Neutral State**: Both icons shown in muted color (`--table-sort-icon-muted`, e.g. 35% opacity).
  - **Asc Active**: Asc icon highlighted with primary color (`--color-primary`, `--table-sort-icon-active`); Desc remains muted.
  - **Desc Active**: Desc icon highlighted with primary color (`--color-primary`, `--table-sort-icon-active`); Asc remains muted.
  - **Multi-Sort Priority Badge**: Subtle badge/superscript indicating sort priority index when multiple columns are active.
- [ ] Custom `headerSlots` retain precedence and receive scoped slot props: `{ column, sortDirection, sortPriority, toggleSort }`.
- [ ] Accessibility (WCAG 2.1 AA):
  - Set `aria-sort="ascending" | "descending" | "none"` on sortable `<th>` elements.
  - Unique `aria-label` per button and full keyboard navigation support (`Tab`, `Enter`, `Space`).

### 5. Documentation & Tests
- [ ] Update `/components/datatable` in showcase with:
  - Single-sort example with baseline reset demonstration.
  - Multi-sort example with priority badges.
  - Custom header slot integration example.
- [ ] Update `.agents/skills/katlux-components/SKILL.md` (and atomic `KDatatable.md`).
- [ ] Comprehensive unit tests:
  - `ADataProvider`: `resetSort()` restores `_initialSortList` for both client and server providers.
  - `KDatatable`: prop toggling, single-sort override, multi-sort priority badges, baseline reset, and represented/unrepresented initial sort states.

---

## Technical Notes
- **Zero Shadow State**: `KDatatable` never stores local sort refs; header states are pure reactive computed projections of `dataProvider.sortList`.
- Use scoped SCSS and CSS custom properties (`--table-sort-icon-muted`, `--table-sort-icon-active`, `--table-sort-badge-bg`).

---

## Verification
- Command: `npm run ai:test:changed`
- Full suite: `npm run ai:test`
- Showcase page: `/components/datatable`
