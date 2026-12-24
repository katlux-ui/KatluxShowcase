# [TASK-253] Umbrella: Parametric automatic offline sync, online reconciliation, and conflict resolution

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers`, `@katlux/toolkit`
- **Type**: `Feature`
- **Related Tasks**: TASK-006
- **Assignee**: Unassigned
- **Created At**: 2026-12-14T23:52:41.329Z
- **Updated**: 2026-12-22

---

## 1. Objective

Currently, Katlux only supports manual offline mutation queuing via `RequestQueue`, where the consuming application must decide when to invoke `flushAll()`. There is no parametric automatic `online`-event reconciliation, configurable conflict resolution, two-way offline-first local database synchronization, or WebSocket-backed delta catch-up sync upon reconnect.

---

## 2. Scope & Requirements

- `@katlux/providers`: parametric auto-flush orchestrator, two-way IndexedDB offline-first dataset sync, conflict resolution policies, E2EE compatibility, and optional `TASK-006` real-time reconnect reconciliation
- `@katlux/toolkit`: reactive `useOfflineSync` composable, showcase docs, MCP manifests, and skill references

---

## 3. Notes

Umbrella tracker for parametric automatic offline sync. Related to TASK-006 (WebSocket/SSE real-time delta reconciliation on reconnect) and the PWA readiness task. Core HTTP `online`-event flushing, two-way IndexedDB sync, and conflict resolution work independently without WebSockets, while real-time push sync builds on TASK-006.

---

## 4. Subtasks

- [ ] **TASK-253-01**: Add parametric auto-flush orchestrator and WebSocket reconnect reconciliation in RequestProvider/RequestQueue (`[ ] TODO`)
- [ ] **TASK-253-02**: Implement two-way offline-first IndexedDB sync and parametric conflict resolution in DataProviders (`[ ] TODO`)
- [ ] **TASK-253-03**: Expose useOfflineSync composable in @katlux/toolkit and sync docs, MCP, and skills (`[ ] TODO`)

---

## 5. Acceptance Criteria

- [ ] Parametric auto-sync configuration (`IOfflineSyncOptions`) allowing opt-in triggers (`onOnline`, `onReconnect`, `onVisibilityChange`, `intervalMs`, backoff) while preserving manual `flushAll()` as the default
- [ ] Two-way offline-first local IndexedDB synchronization and parametric conflict resolution (`server-wins`, `client-wins`, `last-write-wins`, custom resolver) preserving E2EE zero-trust invariants
- [ ] Optional real-time WebSocket/SSE reconnect delta reconciliation (`TASK-006` integration) and reactive `@katlux/toolkit` composable (`useOfflineSync`)
- [ ] Unit tests, showcase documentation, MCP manifests, and AI skills updated with `npm run ai:test` and `npm run ai:check` passing
