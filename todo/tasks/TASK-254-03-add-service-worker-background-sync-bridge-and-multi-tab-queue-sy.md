# [TASK-254-03] Add Service Worker Background Sync bridge and multi-tab queue sync in RequestQueue

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`services/RequestProvider/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-254`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-14T23:53:17.615Z
- **Updated**: 2026-12-22

---

## 1. Objective

In installed PWAs, users may queue mutations and close or background tabs before connectivity returns. `RequestQueue` needs a Service Worker Background Sync trigger bridge and multi-tab `BroadcastChannel` synchronization.

---

## 2. Scope & Requirements

- Add Service Worker Background Sync (`sync` / `periodicsync`) registration and message bridge for `RequestQueue`
- Add `BroadcastChannel` multi-tab state sync across open PWA windows and unit tests

---

## 3. Notes

Independent of TASK-006 (WebSockets). Integrates cleanly with TASK-253-01 (`RequestQueue` parametric auto-sync orchestrator) when present.

---

## 4. Acceptance Criteria

- [ ] Add Service Worker Background Sync (`sync` / `periodicsync` event) message bridge so Service Workers can trigger `RequestQueue.flushAll()` when tabs are backgrounded or closed
- [ ] Add `BroadcastChannel` multi-tab queue state synchronization so queue updates, dead-letter events, and flushes stay consistent across open PWA windows
- [ ] Unit tests cover Background Sync bridge dispatch and multi-tab `BroadcastChannel` synchronization with `npm run ai:test` passing
