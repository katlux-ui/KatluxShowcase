# [TASK-006] WebSocket / SSE Real-time Reactive Provider

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers`
- **Assignee**: Unassigned

---

## Description
Create a real-time data provider adapter that listens to Server-Sent Events (SSE) or a WebSocket stream and automatically dispatches granular updates (inserts, updates, deletes) into the existing cached dataset.

---

## Acceptance Criteria
- [ ] Extends `ADataProvider`.
- [ ] Subscribes to events and reactively modifies the in-memory or indexedDB cache.
- [ ] Connected datatables or lists update live without full page refresh.

---

## Verification
- Showcase page: `/providers/data`
