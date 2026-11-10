# [BUG-038] Modern Preset Datatable Row Height Desync Breaks Virtual Scroll Viewport

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / UI & Virtual Scrolling)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/preset-modern`, `@katlux/toolkit` / `KDatatable.vue`
- **Related Files**: `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue:130, 647-697`, `packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.global.vue:116`
- **Assignee**: Unassigned

---

## Description

Virtual scroll windowing calculations rely on an accurate `itemHeight` to position virtual spacer elements (`.k-virtual-spacer.is-top` and `.is-bottom`) and calculate visible slice ranges.

In `@katlux/preset-modern`:
1. `KDatatable.global.vue:116` always defaults `itemHeight: 40`.
2. Modern preset's internal default was intended to be `itemHeight: 50`, but this is overridden by the global wrapper.
3. In Modern preset CSS (`KDatatable.vue:647-697`), the table row (`tr`) height is not pinned; due to cell paddings and typography, rendered rows measure approximately **56px**.
4. In a 1,000-row table, the virtual spacer calculates $1000 \times 40\text{px} = 40,000\text{px}$, but the rendered content occupies $1000 \times 56\text{px} = 56,000\text{px}$.
5. As the user scrolls toward the bottom of the table, the viewport drifts significantly out of alignment, causing bottom rows to become clipped, unreachable, or display duplicated rows.
6. Existing tests did not catch this because they explicitly passed `itemHeight: 50` in the test props.

---

## Acceptance Criteria

1. **Preset-Aware Default Item Height**:
   - Modern preset `KDatatable` must use an `itemHeight` default that matches its rendered CSS row height (e.g. `56px`), or pin the row height strictly via CSS to match the virtual scroll calculation.
2. **Explicit CSS Height Enforcement**:
   - Pin row height in Modern preset CSS using CSS variables (e.g. `height: var(--k-datatable-row-height, 50px); max-height: var(--k-datatable-row-height, 50px);`) so content never expands beyond the JS windowing contract.
3. **Automated Component Test**:
   - Add a test mounting Modern preset `KDatatable` in virtual mode without explicit `itemHeight` and verify spacer calculation matches rendered row heights.
