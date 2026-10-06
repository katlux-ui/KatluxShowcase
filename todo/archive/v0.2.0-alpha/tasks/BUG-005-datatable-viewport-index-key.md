# [BUG-005] KDatatable Window-Local Index Used as Key (Virtual Scroll Row Recycling)

- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/toolkit` / `KDatatable`
- **Assignee**: Antigravity

---

## Description
When a row in `KDatatable` lacks a unique `id`, the `getRowKey` function falls back to using the `index` provided by the `v-for` loop. 
However, in virtual scroll mode, `displayRows` is a sliced window of the data array. Thus, `index` always ranges from `0` to the viewport limit (e.g., `10`), regardless of the actual scroll position. 
When the user scrolls, Vue sees the same `key=0` and recycles the DOM element incorrectly instead of shifting it out of view. This leads to severe visual bugs and state desync during scrolling.

---

## Proposed Fix
- [x] Update `KDatatable.vue` line `44` to pass the global index to `getRowKey`:
      `:key="getRowKey(row, props.virtualScroll ? startIndex + index : index)"`
- [x] Verify that scrolling tables without IDs properly mounts and unmounts DOM nodes without reusing them for different rows.

---

## Technical Notes
- Applies to both `@katlux/toolkit/src/runtime/presets/default/components/KDatatable` and `preset-modern`.
