# [BUG-007] KLineChart Dot Remains Enlarged After Mouse Leave

- **Status**: `[x] COMPLETED`
- **Priority**: `P3 (Medium)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/block-charts` / `KLineChart`
- **Assignee**: Antigravity

---

## Description
When hovering over `KLineChart`, the SVG interaction layer tracks the closest point and the Canvas layer redraws it with a larger radius (`5px` vs `3px`).
When the mouse leaves the chart, `onMouseLeave` is triggered and `hoveredIndex` is correctly reset to `-1`. However, because `hoveredIndex` is not in the `watch` array that triggers the Canvas `draw()` function, the canvas is never repainted. The enlarged dot remains frozen on the screen until a scroll, pan, or resize event forces a redraw.

---

## Proposed Fix
- [x] Add `hoveredIndex` to the `watch` dependency list that triggers `draw()` in `KLineChart.vue`.
- [x] Ensure that triggering `draw()` on hover states doesn't severely impact performance on dense charts.

---

## Technical Notes
- The separation of the SVG interaction layer and Canvas drawing layer caused this reactivity gap.
