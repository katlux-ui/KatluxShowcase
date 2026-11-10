# [BUG-041] Gantt Drag `captureClick` Window Listener Swallows All Page Clicks for 100ms

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / UI & Usability)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/block-charts`, `@katlux/toolkit` / `KGantt.vue`
- **Related Files**: `packages/katlux-block-charts/src/runtime/components/KGantt/KGantt.vue:320-330`
- **Assignee**: Unassigned

---

## Description

In `KGantt.vue`, after a task bar drag or resize operation finishes, a global capture-phase click listener is attached to `window` to prevent the trailing `click` event from triggering task detail modals or selection:
```js
window.addEventListener('click', captureClick, { capture: true })
setTimeout(() => {
    window.removeEventListener('click', captureClick, { capture: true })
}, 100)
```

Because this listener is added to `window` with `{ capture: true }` and calls `event.stopPropagation()` unconditionally, it swallows **every click event anywhere on the entire web page** for 100 milliseconds after any Gantt interaction.

If a user drags a task and immediately clicks a button, a navigation menu, or an unrelated modal, the click event is swallowed and lost.

---

## Acceptance Criteria

1. **Scope Capture Listener to Component Root**:
   - Scope the trailing click suppression listener strictly to the Gantt chart's own container element (`chartRef.value`), never to `window`.
2. **Targeted Event Suppression**:
   - Only suppress clicks if the event originated from within the specific task bar that was dragged.
3. **Automated Unit Tests**:
   - Add a test verifying that clicks on outside elements (such as buttons outside the Gantt container) are not intercepted or suppressed after a Gantt drag.
