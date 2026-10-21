# [TASK-020] KDatatable Built-in Interactive Column Sorting UI (`allowSortButtons`)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/presets`, `@katlux/preset-modern` / `KDatatable`
- **Assignee**: Unassigned

---

## Description
Provide an opt-in, clean in-header sorting UI across all presets featuring a `KDatatable` implementation (currently `@katlux/toolkit` default preset and `@katlux/preset-modern`). When enabled via `allowSortButtons`, headers render dedicated ascending and descending icon buttons (using existing `chevron` or `arrow` SVGs).

The dual-icon design clearly signals sortability at a glance: in neutral state, both icons appear in a subtle muted color; clicking Asc activates ascending and highlights the Asc button; clicking Desc activates descending and highlights the Desc button; clicking an already active button deactivates it back to neutral (`sortList = []`). The active sort directly mutates `dataProvider.sortList` and previous sort state is forgotten.

---

## Acceptance Criteria
- [ ] Implement across all presets containing `KDatatable`:
  - Default preset in `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue`).
  - Modern preset in `@katlux/preset-modern` (`packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue`).
- [ ] Add `allowSortButtons?: boolean | string[]` prop to `KDatatable`:
  - `true`: enable sort buttons on all visible columns.
  - `string[]`: enable sort buttons only on specified column field names.
  - `false` (default): disabled for backwards compatibility (headers remain static text).
- [ ] Header Sort UI & Button Interaction:
  - Each sortable header displays a compact dual-button group (Asc and Desc icons using `chevron` or `arrow-up`/`arrow-down`).
  - **Neutral State**: Both icons shown in muted color (`--table-sort-icon-muted`, e.g. 35% opacity).
  - **Asc Active**: Asc icon button highlighted with primary theme color (`--color-primary`); Desc icon remains muted.
  - **Desc Active**: Desc icon button highlighted with primary theme color (`--color-primary`); Asc icon remains muted.
  - **Deactivation to Neutral**: Clicking the currently active button switches the state back to neutral (`sortList = []`).
  - Clicking the opposite button switches directly to that direction.
- [ ] Directly mutates/updates `dataProvider.sortList`:
  - Activating a column sets `sortList = [{ field, direction }]`.
  - Toggling an active button off sets `sortList = []`.
- [ ] Custom `headerSlots` retain precedence if provided by developers.
- [ ] Accessibility (WCAG 2.1 AA):
  - Set `aria-sort="ascending" | "descending" | "none"` on sortable `<th>` elements.
  - Unique `aria-label` per button and full keyboard navigation support (`Tab`, `Enter`, `Space`).
- [ ] Documentation Updates:
  - Update `/components/datatable` in showcase.
  - Update `.agents/skills/katlux-components/SKILL.md`.
- [ ] Unit tests verifying prop toggling, button activation, neutral reset, provider sync, and keyboard triggers in all presets.

---

## Technical Notes
- Zero shadow state in `KDatatable`: `dataProvider.sortList` remains the single source of truth.
- Use scoped SCSS and CSS custom properties (`--table-sort-icon-muted`, `--table-sort-icon-active`).

---

## Verification
- Command: `npx vitest run packages/katlux-toolkit/src/runtime/components/KDatatable/ packages/katlux-preset-modern/`
- Showcase page: `/components/datatable`
