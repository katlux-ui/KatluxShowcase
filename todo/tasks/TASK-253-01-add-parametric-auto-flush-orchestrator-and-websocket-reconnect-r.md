# [TASK-253-01] Add parametric auto-flush orchestrator and WebSocket reconnect reconciliation in RequestProvider/RequestQueue

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`services/RequestProvider/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-253`
- **Related Tasks**: TASK-006
- **Assignee**: Unassigned
- **Created At**: 2026-12-14T23:52:53.611Z
- **Updated**: 2026-12-22

---

## 1. Objective

`RequestQueue` requires explicit manual `flushAll()` calls from the application and has no parametric auto-flush orchestrator or reconnect reconciliation hook with `RealtimeProvider` (`TASK-006`).

---

## 2. Scope & Requirements

- Extend `RequestQueue` and `RequestProvider` with parametric `IOfflineSyncOptions` (`onOnline`, `onReconnect`, `onVisibilityChange`, `intervalMs`, backoff, `syncMode`) and lifecycle cleanup
- Integrate optional reconnect delta catch-up with `TASK-006` (`RealtimeProvider` / `RequestProviderRegistry`) so queued local mutations flush and missed server deltas replay in deterministic order

---

## 3. Notes

HTTP `online`/visibility/interval auto-flush works standalone; `TASK-006` dependency applies to the optional WebSocket/SSE reconnect delta catch-up channel (`RealtimeProvider`).

---

## 4. Acceptance Criteria

- [ ] Parametric `IOfflineSyncOptions` on `RequestQueue` / `RequestProvider` supporting opt-in `onOnline`, `onReconnect`, `onVisibilityChange`, `intervalMs`, and exponential backoff without breaking manual `flushAll()` default
- [ ] SSR-safe browser event listeners (`window` `online`/`offline`, `document` `visibilitychange`) with clean `dispose()` / unregister lifecycle
- [ ] Optional WebSocket/SSE reconnect reconciliation hook integrating with `TASK-006` (`RealtimeProvider` delta catch-up + `RequestProviderRegistry` tag refresh)
- [ ] Unit tests covering parametric trigger combinations, backoff/retry behavior, and reconnect ordering with `npm run ai:test` passing
