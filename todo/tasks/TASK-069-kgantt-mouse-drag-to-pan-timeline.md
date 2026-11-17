# [TASK-069] KGantt Mouse Drag-to-Pan (Move Timeline by Mouse Drag When Zoomed)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`components/KGantt/**`)
- **Related Files**:
  - `packages/katlux-toolkit/src/runtime/presets/default/components/KGantt/KGantt.vue`
  - `packages/katlux-toolkit/src/runtime/presets/default/components/KGantt/KGanttTimeline.vue`
  - `packages/katlux-toolkit/src/runtime/presets/default/components/KGantt/KGanttRuler.vue`
  - `packages/katlux-toolkit/src/runtime/components/KGantt/KGantt.logic.ts`
  - `apps/showcase/pages/components/gantt.vue`
  - `tests/pages/components/gantt.test.ts`
- **Assignee**: Unassigned

---

## 1. Description
When interacting with charts (e.g. `KLineChart`, `KAreaChart`), users can click and drag with the mouse to pan across zoomed-in data. In `KGantt`, however, dragging the mouse across the timeline area currently either fails to trigger panning, conflicts with task item dragging, or is blocked by table cell layout / missing event delegation across the ruler and timeline cells.

This task adds smooth, intuitive mouse-drag timeline panning to `KGantt` when zoomed in or when viewing a subset of the date/numeric range, matching the interactive panning behavior of charts.

---

## 2. Root Cause & Current Limitations
1. **Target Filtering in `onMouseDown`**:
   - In `KGantt.vue`, `onMouseDown` checks `target.closest('[data-field="ganttTimeline"]')`.
   - `KDatatable` cell rendering or wrapper DOM elements may not reliably match this selector (e.g. clicking on the timeline ruler header `th`, empty space between tasks in `gantt-cell`, or the background grid lines).
2. **Event Delegation & Drag Mode Conflict**:
   - When users drag a task bar, task repositioning or resizing handles take precedence.
   - Panning should activate only when dragging on the timeline background, grid lines, or ruler header (`KGanttRuler`), without triggering task drag or row selection.
3. **Cursor Feedback**:
   - The cursor should dynamically indicate panning capability (e.g. `cursor: grab` when hovering empty timeline/ruler space, and `cursor: grabbing` while actively panning).
4. **Boundary & Zoom Check**:
   - Panning should update `startingPoint` and `endingPoint` via `moveTime(deltaMs)` proportional to the dragged distance in pixels (`msPerPx`).

---

## 3. Architecture & Implementation Plan

### 3.1. Unified Pan Handler in `KGantt.vue`
- Update `onMouseDown`:
  - Detect clicks initiated anywhere inside the timeline column (`td[data-field="ganttTimeline"]`, `th[data-field="ganttTimeline"]`, `.gantt-cell`, `.gantt-bar-wrapper`, or `.gantt-ruler`).
  - Ignore clicks on `.gantt-bar`, `.gantt-resize-handle`, `.gantt-actions`, or tree navigation/checkbox columns.
  - Track `ganttDragStartX` and attach `window` listeners for `mousemove` and `mouseup`.

### 3.2. Proportional Time Delta (`msPerPx`)
- Calculate pixel-to-time ratio based on current timeline wrapper width:
  ```typescript
  const viewportDuration = props.globalDateRange.end - props.globalDateRange.start
  const msPerPx = viewportDuration / wrapperWidth
  // Dragging left (deltaX < 0) pans forward in time (+time)
  props.moveTime?.(-deltaX * msPerPx)
  ```
- Ensure delta respects timeline boundaries (`startingPoint` and `endingPoint`).

### 3.3. UX & Visual Feedback
- Add CSS styling to `.gantt-cell`, `.gantt-bar-wrapper`, and `.gantt-ruler`:
  - Set `cursor: grab` when hovering pan-eligible empty areas.
  - Apply `cursor: grabbing` to the Gantt container while dragging.
  - Ensure text selection (`user-select: none`) is suppressed during mouse panning so labels aren't highlighted.

---

## 4. Acceptance Criteria
- [ ] Clicking and dragging left/right on empty timeline space or the ruler moves the timeline smoothly.
- [ ] Dragging on a task bar moves/resizes the task as usual (no panning conflict).
- [ ] Tree/resource columns and row action buttons remain interactive and do not initiate panning.
- [ ] Mouse cursor displays `grab` on empty timeline/ruler space and `grabbing` while dragging.
- [ ] Panning works in both `date` mode and `numeric` mode.
- [ ] All unit and page tests pass: `npm run ai:test`.

